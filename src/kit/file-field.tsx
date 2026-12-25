// Kit: the file kind of Field. Loaded on screens that upload files.
import { FileInput, FileInputTrigger } from '@ui-sdk/solid/file-input'
import type { FileField } from './field'
import { useChange } from './sheet-form'

export default function FileBox(props: { field: FileField }) {
  const change = useChange(() => props.field)
  const picked = () => props.field.value.map((file) => file.name).join(', ')
  return (
    <FileInput
      class="hold"
      accept={props.field.accept}
      multiple={props.field.many}
      value={props.field.value}
      onValueChange={change}
    >
      <FileInputTrigger class={['in w file', { mono: picked() !== '' }]}>
        {picked() || (props.field.many ? 'Choose files' : 'Choose a file')}
      </FileInputTrigger>
    </FileInput>
  )
}
