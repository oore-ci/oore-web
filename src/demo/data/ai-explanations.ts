import type { AiSettings, BuildExplanation } from '@oore/client/models'
import { BUILD_IDS, ago } from '../seed'

/** The owner turned on Claude explanations, with failures explained as they happen. */
export const demoAiSettings: AiSettings = {
  enabled: true,
  auto_explain: true,
  explain_crashes: true,
  provider: 'anthropic',
  model: 'claude-opus-5-6',
  has_api_key: true,
  api_key_last4: '7Qx2',
  calls_today: 14,
  daily_limit: 200,
  updated_at: ago(86_400 * 3),
}

/** Explanations already written, as auto-explain would leave them. */
export const demoBuildExplanations = {
  [BUILD_IDS.failed2]: {
    build_id: BUILD_IDS.failed2,
    status: 'ready',
    summary: 'The Android app’s Kotlin code did not compile.',
    cause:
      '`DeliverySlots.kt` calls `toLocalDateTime`, which the file does not import, and passes a `String` where an `Instant` is expected. Gradle stopped at `:app:compileDebugKotlin`, so nothing in Dart is at fault.',
    fix_steps: [
      'In `DeliverySlots.kt`, import `kotlinx.datetime.toLocalDateTime` for line 42.',
      'On line 57, turn the text into an `Instant` with `Instant.parse(…)` before passing it on.',
      'Run `flutter build apk --debug` locally, then commit and run the pipeline again.',
    ],
    category: 'code',
    confidence: 'high',
    relevant_lines: [
      'DeliverySlots.kt:42:31 Unresolved reference: toLocalDateTime',
      'DeliverySlots.kt:57:18 Type mismatch: inferred type is String but Instant was expected',
    ],
    provider: 'anthropic',
    model: 'claude-opus-5-6',
    requested_at: ago(3600 * 5 - 30),
    finished_at: ago(3600 * 5 - 70),
  },
} satisfies Partial<Record<string, BuildExplanation>>

/** What the demo model answers when someone asks, by build. */
type DemoAnswer = Pick<
  BuildExplanation,
  | 'summary'
  | 'cause'
  | 'fix_steps'
  | 'category'
  | 'confidence'
  | 'relevant_lines'
>

export const demoExplanationAnswers = new Map<string, DemoAnswer>([
  [
    BUILD_IDS.failed1,
    {
      summary: 'A Stripe v3 test expects a declined payment but gets pending.',
      cause:
        'In `test/stripe_v3/handler_test.dart`, StripeV3Handler returns `PaymentStatus.pending` for an expired card where the test expects `declined`. The stripe_sdk 3.0.0 upgrade on this branch reports card errors asynchronously, so the handler now sees pending first. The checkout timeout test also failed, but it is marked flaky and failed on builds #42 and #45 too.',
      fix_steps: [
        'In `StripeV3Handler`, map the `requires_payment_method` status with a `card_declined` error to `PaymentStatus.declined`.',
        'Run `flutter test test/stripe_v3/handler_test.dart` locally.',
        'Push the fix; the checkout timeout test is flaky and needs no change here.',
      ],
      category: 'code',
      confidence: 'high',
      relevant_lines: [
        '00:05 +38 -1: test/stripe_v3/handler_test.dart: StripeV3Handler rejects an expired card [E]',
        '  Expected: PaymentStatus:<PaymentStatus.declined>',
        '    Actual: PaymentStatus:<PaymentStatus.pending>',
      ],
    },
  ],
])
