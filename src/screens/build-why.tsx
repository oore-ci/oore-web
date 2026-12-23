// Why a build failed, as a language model read it from the log, and the
// tests that failed in it.
import type {
  BuildExplanation,
  BuildTestResultsResponse,
} from '@oore/client/models'
import { createSignal, For, Show } from 'solid-js'
import {
  codeParts,
  fixSteps,
  mayAskAgain,
  modelName,
  worthAsking,
  writtenBy,
} from '../data/explanation'
import { testLine, type LogSpot, type StepLog } from '../data/steps'
import { failedTests, unlisted, type FailedTest } from '../data/tests'
import { nowSeconds } from '../data/time'
import { Button, Coming, Icon, Log, Mono, Row, Section } from '../kit'

/** A sentence with what sat between backticks set as code. */
export function Said(props: { text: string }) {
  return (
    <For each={codeParts(props.text)} keyed={false}>
      {(part) => (
        <Show when={part().code} fallback={part().text}>
          <Mono>{part().text}</Mono>
        </Show>
      )}
    </For>
  )
}

export function Why(props: {
  /** Nothing yet while the first one is asked for. */
  explanation: BuildExplanation | undefined
  /** Whether this person may have a model explain the build. */
  mayAsk: boolean
  asking: boolean
  onAsk: () => void
  /** Where the log holds a line the explanation quotes. */
  lineHref: (quote: string) => string | undefined
}) {
  /** What was written, and is not being written again. */
  const written = () => (props.asking ? undefined : props.explanation)
  const reader = () => {
    const model = props.explanation?.model
    return model ? `${modelName(model)} is reading the log` : 'Reading the log'
  }
  const refused = () => {
    const told = written()
    return told?.status === 'failed' && props.mayAsk && worthAsking(told)
      ? told
      : undefined
  }
  const ready = () => {
    const told = written()
    return told?.status === 'ready' && told.summary ? told : undefined
  }
  const steps = () =>
    fixSteps(ready() ?? {})
      .map((step) => step.text)
      .join('\n')
  return (
    <>
      <Show when={props.asking || props.explanation?.status === 'pending'}>
        <Section title="Why it failed">
          <Row state="run" title={reader()} />
          {/* The answer lands in the room these keep for it. */}
          <Coming lines={5} />
          <Coming lines={5} />
        </Section>
      </Show>
      <Show when={refused()}>
        {(told) => (
          <Section title="Why it failed">
            <Row
              title="Could not explain this failure"
              meta={told().error?.message}
            >
              <Button onClick={props.onAsk}>Try again</Button>
            </Row>
          </Section>
        )}
      </Show>
      <Show when={ready()}>
        {(told) => (
          <Section
            title="Why it failed"
            aside={writtenBy(told())}
            action={
              props.mayAsk && mayAskAgain(told(), nowSeconds())
                ? { verb: 'Explain again', plain: true, onAct: props.onAsk }
                : undefined
            }
          >
            <Row
              wrap
              title={<Said text={told().summary ?? ''} />}
              meta={
                <Show when={told().cause}>
                  {(cause) => <Said text={cause()} />}
                </Show>
              }
            />
            <Show when={steps()}>
              {(all) => (
                <Row wrap title="To fix it" meta={<Said text={all()} />} />
              )}
            </Show>
            <Show when={told().relevant_lines?.length}>
              <Row
                wrap
                title="In the log"
                meta={
                  <For each={told().relevant_lines} keyed={false}>
                    {(quote, index) => (
                      <>
                        {index > 0 ? '\n' : ''}
                        <Show
                          when={props.lineHref(quote())}
                          fallback={<Mono>{quote().trim()}</Mono>}
                        >
                          {(href) => (
                            <a href={href()}>
                              <Mono>{quote().trim()}</Mono>
                            </a>
                          )}
                        </Show>
                      </>
                    )}
                  </For>
                }
              />
            </Show>
          </Section>
        )}
      </Show>
    </>
  )
}

function FailedTestRow(props: { test: FailedTest; href: string | undefined }) {
  const [open, setOpen] = createSignal(false)
  return (
    <>
      <Row
        wrap
        state="bad"
        title={props.test.name}
        meta={
          <>
            <Mono>{props.test.file}</Mono>
            {props.test.said ? `\n${props.test.said}` : ''}
            {props.test.aside ? `\n${props.test.aside}` : ''}
          </>
        }
      >
        <Show when={props.href}>
          {(href) => <Button href={href()}>In the log</Button>}
        </Show>
        <Show when={props.test.trace}>
          <Button expanded={open()} onClick={() => setOpen((is) => !is)}>
            Stack trace
            <Icon name={open() ? 'up' : 'down'} />
          </Button>
        </Show>
      </Row>
      <Show when={open() && props.test.trace}>
        {(trace) => (
          <Log
            of={props.test.id}
            title="Stack trace"
            state="none"
            lines={trace()
              .split('\n')
              .map((text, index) => ({ n: index + 1, text }))}
          />
        )}
      </Show>
    </>
  )
}

export function FailedTests(props: {
  results: BuildTestResultsResponse
  steps: ReadonlyArray<StepLog>
  lineHref: (at: LogSpot) => string
}) {
  const failed = () => failedTests(props.results)
  const href = (test: FailedTest) => {
    const at = testLine(props.steps, test)
    return at && props.lineHref(at)
  }
  return (
    <Show when={failed().length > 0}>
      <Section
        title="Failed tests"
        count={props.results.summary?.failed}
        aside={unlisted(props.results)}
      >
        <For each={failed()} keyed={(test) => test.id}>
          {(test) => <FailedTestRow test={test()} href={href(test())} />}
        </For>
      </Section>
    </Show>
  )
}
