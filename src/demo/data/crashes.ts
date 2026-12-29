// What Crashlytics tells about each crash of the demo's shop: its stacks, the
// devices it happens on and what they reported.
import type {
  CrashEvent,
  CrashEventSummary,
  CrashExplanation,
  CrashFrame,
  CrashReach,
  CrashReport,
  CrashTrace,
  CrashlyticsIssue,
  ReleaseStore,
} from '@oore/client/models'
import { ago, PROJECT_IDS } from '../seed'
import { demoShopStore } from './version-use'

const DAYS = 7
const DAY = 86_400
const MINUTE = 60
const MB = 1024 * 1024

/** "own|_CouponFieldState.apply|coupon_field.dart|88". */
const frames = (rows: string): Array<CrashFrame> =>
  rows
    .trim()
    .split('\n')
    .map((row) => {
      const [whose, symbol, file, line] = row.split('|')
      return {
        symbol,
        file: file || undefined,
        line: line ? Number(line) : undefined,
        own: whose !== 'lib',
        blamed: whose === 'blamed',
      }
    })

const thread = (title: string, rows: string): CrashTrace => ({
  title,
  message: '',
  kind: 'thread',
  blamed: false,
  caused_previous: false,
  frames: frames(rows),
})

const IDLE = [
  thread(
    'OkHttp Dispatcher',
    `
lib|java.lang.Object.wait|Object.java
lib|okhttp3.internal.concurrent.TaskRunner.awaitTaskToRun|TaskRunner.kt|205
lib|java.lang.Thread.run|Thread.java|1012`,
  ),
  thread(
    'Firebase Background',
    `
lib|jdk.internal.misc.Unsafe.park|Unsafe.java
lib|java.util.concurrent.ThreadPoolExecutor.getTask|ThreadPoolExecutor.java|1123
lib|java.lang.Thread.run|Thread.java|1012`,
  ),
]

interface Told {
  trace: Omit<CrashTrace, 'blamed' | 'caused_previous'>
  signals?: Array<string>
  crumbs: Array<string>
  logs: Array<string>
  answer?: Pick<
    CrashExplanation,
    | 'cause'
    | 'confidence'
    | 'example'
    | 'fix_steps'
    | 'relevant_lines'
    | 'summary'
  >
}

const exception = (title: string, message: string, rows: string) => ({
  title,
  message,
  kind: 'exception',
  frames: frames(rows),
})

/** By the place Crashlytics titles each crash with. */
const TOLD = new Map<string, Told>([
  [
    'coupon_field.dart line 88',
    {
      signals: ['fresh'],
      trace: exception(
        'StateError',
        'Bad state: No element',
        `
lib|ListBase.firstWhere|list.dart|132
blamed|_CouponFieldState._apply|coupon_field.dart|88
own|_CouponFieldState.build.<fn>|coupon_field.dart|141
lib|_InkResponseState.handleTap|ink_well.dart|1185
lib|GestureRecognizer.invokeCallback|recognizer.dart|357
lib|TapGestureRecognizer.handleTapUp|tap.dart|656`,
      ),
      crumbs: [
        'screen_view: Cart',
        'select_content: coupon_field',
        'apply_coupon',
      ],
      logs: ['Cart loaded with 3 items', 'Coupons fetched: 0'],
      answer: {
        summary:
          'Applying a coupon crashes when none of the loaded coupons match.',
        cause:
          '`_CouponFieldState._apply` calls `firstWhere` at `coupon_field.dart:88` without `orElse`. When the list is empty or holds no such code, `firstWhere` throws `Bad state: No element`. It only happens in 2.4.0, so the coupon field most likely came with that version.',
        fix_steps: [
          'Use `firstWhereOrNull` from `package:collection` in `_apply`.',
          'When it answers `null`, show that the code is not valid and return.',
          'Add a widget test that applies a code while the list is empty.',
        ],
        example:
          "final coupon = coupons.firstWhereOrNull((c) => c.code == code);\nif (coupon == null) {\n  setState(() => _error = 'This code is not valid');\n  return;\n}",
        confidence: 'high',
        relevant_lines: [
          'StateError: Bad state: No element',
          '    at _CouponFieldState._apply (coupon_field.dart:88)',
        ],
      },
    },
  ],
  [
    'FlutterJNI.ensureAttachedToNative',
    {
      signals: ['repetitive'],
      trace: exception(
        'java.lang.IllegalStateException',
        'Channel is closed',
        `
lib|io.flutter.embedding.engine.FlutterJNI.ensureAttachedToNative|FlutterJNI.java|331
lib|io.flutter.embedding.engine.FlutterJNI.dispatchPlatformMessage|FlutterJNI.java|1068
lib|io.flutter.plugin.common.MethodChannel.invokeMethod|MethodChannel.java|116
blamed|com.example.shop.StockListener.onUpdate|StockListener.kt|47
own|com.example.shop.StockSocket$listener$1.onMessage|StockSocket.kt|29
lib|okhttp3.internal.ws.RealWebSocket.onReadMessage|RealWebSocket.kt|333`,
      ),
      crumbs: ['screen_view: Product', 'app_background'],
      logs: ['Stock socket open', 'Activity destroyed'],
      answer: {
        summary: 'Stock updates reach Flutter after its engine is gone.',
        cause:
          '`StockListener.onUpdate` calls a `MethodChannel` from the web socket. When the activity was destroyed, the engine is detached and `ensureAttachedToNative` throws. The socket outlives the screen that opened it.',
        fix_steps: [
          'Close the socket in `onDetachedFromEngine`.',
          'Send updates on the main thread, and drop them once detached.',
        ],
        example:
          'override fun onDetachedFromEngine(binding: FlutterPluginBinding) {\n  stockSocket.close()\n  channel.setMethodCallHandler(null)\n}',
        confidence: 'medium',
        relevant_lines: [
          '    at com.example.shop.StockListener.onUpdate (StockListener.kt:47)',
        ],
      },
    },
  ],
  [
    'CheckoutActivity.onResume',
    {
      signals: ['early'],
      trace: {
        title: 'main',
        message: 'Input dispatching timed out',
        kind: 'thread',
        frames: frames(`
lib|android.os.BinderProxy.transactNative|BinderProxy.java
lib|android.app.SharedPreferencesImpl.awaitLoadedLocked|SharedPreferencesImpl.java|283
blamed|com.example.shop.checkout.CartStore.read|CartStore.kt|33
own|com.example.shop.checkout.CheckoutActivity.onResume|CheckoutActivity.kt|71
lib|android.app.Activity.performResume|Activity.java|8514
lib|android.os.Looper.loop|Looper.java|317`),
      },
      crumbs: ['screen_view: Checkout'],
      logs: ['Reading the cart from disk'],
    },
  ],
  [
    'BitmapFactory.nativeDecodeStream',
    {
      trace: exception(
        'java.lang.OutOfMemoryError',
        'Failed to allocate a 48771084 byte allocation with 25165824 free bytes',
        `
lib|android.graphics.BitmapFactory.nativeDecodeStream|BitmapFactory.java
lib|android.graphics.BitmapFactory.decodeStream|BitmapFactory.java|786
blamed|com.example.shop.gallery.PhotoLoader.full|PhotoLoader.kt|58
own|com.example.shop.gallery.PhotoLoader.open|PhotoLoader.kt|21`,
      ),
      crumbs: ['screen_view: Product', 'view_photo'],
      logs: ['Opening photo 4 of 9'],
    },
  ],
  [
    'google_sign_in.dart line 41',
    {
      signals: ['regressed'],
      trace: exception(
        'PlatformException',
        'PlatformException(sign_in_failed, ApiException: 10, null, null)',
        `
lib|StandardMethodCodec.decodeEnvelope|message_codecs.dart|653
lib|MethodChannel._invokeMethod|platform_channel.dart|367
blamed|GoogleSignInButton._signIn|google_sign_in.dart|41`,
      ),
      crumbs: ['screen_view: Sign in', 'login: google'],
      logs: ['Google sign-in started'],
    },
  ],
  [
    'catalog_api.dart line 64',
    {
      signals: ['repetitive'],
      trace: exception(
        'DioException',
        'DioException [connection timeout]: The request took longer than 0:00:05.000000',
        `
lib|DioMixin.fetch|dio_mixin.dart|507
blamed|CatalogApi.page|catalog_api.dart|64
own|CatalogRepository.loadMore|catalog_repository.dart|31
own|ProductListBloc._onScrolled|product_list_bloc.dart|58`,
      ),
      crumbs: ['screen_view: Products', 'view_item_list'],
      logs: ['GET /catalog?page=4', 'Timed out after 5 s, showing page 3'],
      answer: {
        summary: 'Loading more products gives up after 5 seconds.',
        cause:
          '`CatalogApi.page` sets a connection timeout of 5 seconds at `catalog_api.dart:64`. On slow networks that is too short, and `CatalogRepository.loadMore` reports each timeout without trying again. It happens in every version, so it is not new.',
        fix_steps: [
          'Raise `connectTimeout` in `CatalogApi` to 15 seconds.',
          'Try a page again once before `loadMore` reports the error.',
          'Do not report timeouts while the device is offline.',
        ],
        example:
          'final dio = Dio(BaseOptions(\n  connectTimeout: const Duration(seconds: 15),\n));',
        confidence: 'medium',
        relevant_lines: ['    at CatalogApi.page (catalog_api.dart:64)'],
      },
    },
  ],
  [
    'price_parser.dart line 22',
    {
      trace: exception(
        'FormatException',
        'FormatException: Unexpected character (at character 2)',
        `
lib|double.parse|double_patch.dart|112
blamed|PriceParser.parse|price_parser.dart|22
own|CartItem.fromJson|cart_item.dart|17`,
      ),
      crumbs: ['screen_view: Cart'],
      logs: ['Price "1.299,00" was not read'],
    },
  ],
  [
    'checkout_bloc.dart line 119',
    {
      trace: exception(
        'PaymentDeclined',
        'PaymentDeclined: insufficient_funds',
        `
blamed|CheckoutBloc._onPay|checkout_bloc.dart|119
lib|Bloc.on.<fn>|bloc.dart|226`,
      ),
      crumbs: ['screen_view: Checkout', 'begin_checkout'],
      logs: ['Payment intent created', 'Payment refused by the bank'],
    },
  ],
  [
    'product_image.dart line 37',
    {
      signals: ['fresh'],
      trace: exception(
        'ImageCodecException',
        'ImageCodecException: Failed to detect image format',
        `
lib|instantiateImageCodec|painting.dart|2312
blamed|ProductImage._decode|product_image.dart|37
own|ProductImage.build|product_image.dart|52`,
      ),
      crumbs: ['screen_view: Product'],
      logs: ['Image answered with text/html'],
    },
  ],
  [
    'StoreKitBridge.purchase',
    {
      trace: exception(
        'SKErrorDomain',
        'SKErrorDomain Code=2 "Cannot connect to iTunes Store"',
        `
blamed|StoreKitBridge.purchase|StoreKitBridge.swift|88
own|CheckoutViewController.pay|CheckoutViewController.swift|140`,
      ),
      crumbs: ['screen_view: Gift cards'],
      logs: ['Purchase started'],
    },
  ],
  [
    'ProductGallery.swift line 212',
    {
      trace: {
        title: 'com.apple.main-thread',
        message: 'EXC_BAD_ACCESS KERN_INVALID_ADDRESS',
        kind: 'thread',
        frames: frames(`
lib|objc_release|libobjc.A.dylib
blamed|ProductGallery.cell(for:)|ProductGallery.swift|212
own|ProductGallery.collectionView(_:cellForItemAt:)|ProductGallery.swift|164
lib|-[UICollectionView _createPreparedCellForItemAtIndexPath:]|UIKitCore`),
      },
      crumbs: ['screen_view: Product', 'swipe_gallery'],
      logs: ['Loaded 12 thumbnails'],
    },
  ],
  [
    'PaymentSheet.present',
    {
      signals: ['fresh'],
      trace: {
        title: 'com.apple.main-thread',
        message: 'EXC_BAD_ACCESS',
        kind: 'thread',
        frames: frames(`
lib|swift_retain|libswiftCore.dylib
blamed|PaymentSheet.present|PaymentSheet.swift|96
own|CheckoutViewController.pay|CheckoutViewController.swift|140
lib|-[UIApplication sendAction:to:from:forEvent:]|UIKitCore`),
      },
      crumbs: ['screen_view: Checkout', 'begin_checkout'],
      logs: ['Payment intent created'],
    },
  ],
])

const PHONES = {
  google_play: {
    devices: ['Google Pixel 8', 'Samsung Galaxy S23', 'Xiaomi Redmi Note 12'],
    systems: ['Android (15)', 'Android (14)', 'Android (13)'],
  },
  app_store: {
    devices: ['Apple iPhone 15', 'Apple iPhone 13', 'Apple iPhone SE'],
    systems: ['iOS (19.1)', 'iOS (18.6)', 'iOS (18.2)'],
  },
}

/** The count in parts that get smaller: 14 is 8, 4 and 2. */
function parted(names: ReadonlyArray<string>, issue: CrashlyticsIssue) {
  let events = issue.events ?? 0
  let devices = issue.devices ?? 0
  return names.flatMap((name, at): Array<CrashReach> => {
    const last = at === names.length - 1
    const take = (left: number) => (last ? left : Math.ceil(left * 0.6))
    const part = { events: take(events), devices: take(devices) }
    events -= part.events
    devices -= part.devices
    return part.events > 0
      ? [{ name, ...part, devices: Math.max(1, part.devices) }]
      : []
  })
}

const isoDay = (at: number) => new Date(at * 1000).toISOString().slice(0, 10)

/** Its versions, newest first, as Crashlytics names them. */
const versionsOf = (store: ReleaseStore, issue: CrashlyticsIssue) => {
  const all = demoShopStore(store)?.versions ?? []
  const names = all
    .filter(
      ({ version_name: name }) =>
        name <= (issue.last_version ?? name) &&
        name >= (issue.first_version ?? name),
    )
    .map(({ version_name, build }) => `${version_name} (${build})`)
  return parted(names, issue)
}

const issuesOf = (projectId: string, store: ReleaseStore) =>
  projectId === PROJECT_IDS.flutterShop
    ? [
        ...(demoShopStore(store)?.crashes.issues ?? []),
        ...(demoShopStore(store)?.crashes.non_fatals ?? []),
      ]
    : []

function find(projectId: string, store: ReleaseStore, crashId: string) {
  const issue = issuesOf(projectId, store).find(({ id }) => id === crashId)
  const told = issue && TOLD.get(issue.title)
  return issue && told ? { issue, told } : undefined
}

/** The open crashes of a version, with the part of each that is its own. */
export const demoCrashes = (
  projectId: string,
  store: ReleaseStore,
  version: string | null,
  nonFatal: boolean,
): Array<CrashlyticsIssue> =>
  issuesOf(projectId, store).flatMap((issue) => {
    if ((issue.kind === 'non_fatal') !== nonFatal) return []
    if (!version) return [issue]
    const own = versionsOf(store, issue).find(({ name }) => name === version)
    return own ? [{ ...issue, events: own.events, devices: own.devices }] : []
  })

function eventsOf(
  store: ReleaseStore,
  issue: CrashlyticsIssue,
  version: string | null,
): Array<CrashEventSummary> {
  const versions = versionsOf(store, issue).map(({ name }) => name)
  const { devices, systems } = PHONES[store]
  return Array.from({ length: Math.min(issue.events ?? 0, 12) }, (_, at) => ({
    id: `${issue.id.slice(0, 12)}${at}`,
    at: (issue.last_seen_at ?? 0) - at * 211 * MINUTE,
    version: version ?? versions[at % versions.length] ?? '',
    device: devices[at % devices.length],
    system: systems[at % systems.length],
  }))
}

const textOf = (trace: Told['trace']) =>
  [
    trace.kind === 'thread'
      ? `Thread ${trace.title}: ${trace.message}`
      : `${trace.title}: ${trace.message}`,
    ...trace.frames.map(({ symbol, file, line }) =>
      file ? `    at ${symbol} (${line ? `${file}:${line}` : file})` : symbol,
    ),
  ].join('\n')

export function demoCrash(
  projectId: string,
  store: ReleaseStore,
  crashId: string,
  version: string | null,
): CrashReport | undefined {
  const found = find(projectId, store, crashId)
  if (!found) return undefined
  const { told } = found
  const versions = versionsOf(store, found.issue)
  const own = version && versions.find(({ name }) => name === version)
  const issue = own
    ? { ...found.issue, events: own.events, devices: own.devices }
    : found.issue
  const { devices, systems } = PHONES[store]
  const week = Array.from({ length: DAYS }, (_, at) => isoDay(ago(at * DAY)))
  const reach = parted(week, issue)
  return {
    issue,
    state: 'open',
    signals: told.signals ?? [],
    first_seen_at: ago(told.signals?.includes('fresh') ? 3 * DAY : 64 * DAY),
    days: week
      .map(
        (name) =>
          reach.find((day) => day.name === name) ?? {
            name,
            events: 0,
            devices: 0,
          },
      )
      .toReversed(),
    versions,
    devices: parted(devices, issue),
    systems: parted(systems, issue),
    events: eventsOf(store, issue, version),
    stack_trace: textOf(told.trace),
  }
}

export function demoCrashEvent(
  projectId: string,
  store: ReleaseStore,
  crashId: string,
  eventId: string,
  /** What the app wrote about a person is for who may build it. */
  whole: boolean,
): CrashEvent | undefined {
  const found = find(projectId, store, crashId)
  const listed = found ? eventsOf(store, found.issue, null) : []
  const event = listed.find(({ id }) => id === eventId)
  // The oldest one is about to leave Crashlytics: listed, but gone.
  if (!found || !event || event === listed[11]) return undefined
  const { logs, crumbs, trace } = found.told
  const at = event.at ?? 0
  return {
    event,
    traces: [
      { ...trace, blamed: true, caused_previous: false },
      ...(store === 'google_play' ? IDLE : []),
    ],
    architecture: 'arm64',
    process_state: 'foreground',
    orientation: 'portrait',
    modified_system: false,
    memory_free: 1240 * MB,
    memory_used: 4904 * MB,
    storage_free: 38_200 * MB,
    storage_used: 83_600 * MB,
    session: whole
      ? {
          user_id: 'shopper-20418',
          keys: [
            { name: 'cart_items', value: '3' },
            { name: 'checkout_flow', value: 'express' },
            { name: 'currency', value: 'EUR' },
          ],
          logs: logs.map((text, index) => ({
            at: at - (logs.length - index) * 9,
            text,
          })),
          breadcrumbs: crumbs.map((text, index) => ({
            at: at - (crumbs.length - index) * 20,
            text,
          })),
        }
      : undefined,
  }
}

/** What the demo model answers about a crash. */
export const demoCrashAnswer = (
  projectId: string,
  store: ReleaseStore,
  crashId: string,
): Told['answer'] => find(projectId, store, crashId)?.told.answer

/** The crash most people meet was explained this morning. */
export function demoCrashExplanations(): Array<[string, CrashExplanation]> {
  const store = 'google_play'
  const projectId = PROJECT_IDS.flutterShop
  return issuesOf(projectId, store)
    .slice(0, 1)
    .map(({ id, title }) => [
      `${projectId} ${store} ${id}`,
      {
        crash_id: id,
        status: 'ready',
        fix_steps: [],
        relevant_lines: [],
        ...TOLD.get(title)?.answer,
        provider: 'anthropic',
        model: 'claude-opus-5-6',
        requested_at: ago(3 * 3600),
        finished_at: ago(3 * 3600 - 14),
      },
    ])
}
