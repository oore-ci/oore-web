// The apps' logos: the one question that fetches them all, and uploading or
// removing the one a person chose.
import { removeProjectLogo, setProjectLogo } from '@oore/client/operations'
import { listProjectLogosOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, onSettled } from 'solid-js'
import { readLogosFrom } from '../kit/logos'
import { answer } from './answer'
import { optional } from './cache'
import { client } from './client'
import { base64 } from './files'
import { fitted, logoAddresses } from './logo-rules'
import { mutateActionAsked } from './refresh'
import { session } from './session'

/** While the daemon still looks through the repositories. */
const LOOKING_MS = 5000

function useLogoList() {
  return useQuery(() => ({
    ...optional(listProjectLogosOptions({ client: client() })),
    refetchInterval: (query) =>
      query.state.data?.pending ? LOOKING_MS : false,
  }))
}

/** Hands every Cover its picture. The frame calls it once. */
export function useLogos(): void {
  const listed = useLogoList()
  // An older daemon has no logos: every app then wears its letters.
  const found = createMemo(() =>
    listed.isPending
      ? undefined
      : logoAddresses(answer(listed)?.logos ?? [], session().instance.baseUrl),
  )
  onSettled(() => {
    readLogosFrom(found)
  })
}

/** Where one app's logo comes from. */
export function useLogoSource(projectId: () => string) {
  const listed = useLogoList()
  return () =>
    answer(listed)?.logos.find((logo) => logo.project_id === projectId())
      ?.source
}

/** Sharp enough for the largest place a logo stands in. */
const SIDE = 512

/**
 * Any picture this browser can show, SVG too, as a PNG of a sensible size, or
 * nothing when the file is none.
 */
export async function drawnLogo(file: File): Promise<File | undefined> {
  const address = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = address
    await image.decode()
    const { width, height } = fitted(
      image.naturalWidth || SIDE,
      image.naturalHeight || SIDE,
      SIDE,
    )
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')?.drawImage(image, 0, 0, width, height)
    const png = await new Promise<Blob | null>((done) => {
      canvas.toBlob(done, 'image/png')
    })
    return png ? new File([png], 'logo.png', { type: 'image/png' }) : undefined
  } catch {
    return undefined
  } finally {
    URL.revokeObjectURL(address)
  }
}

export function useLogoActions(projectId: () => string) {
  const path = () => ({ project_id: projectId() })
  return {
    upload: mutateActionAsked(
      async (file: File) =>
        setProjectLogo({
          client: client(),
          path: path(),
          body: { image_base64: await base64(file) },
        }),
      'listProjectLogos',
    ),
    remove: mutateActionAsked<void, unknown>(
      () => removeProjectLogo({ client: client(), path: path() }),
      'listProjectLogos',
    ),
  }
}
