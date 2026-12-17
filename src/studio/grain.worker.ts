import { exteriorFields, movementFields } from './grain'

self.onmessage = (event: MessageEvent<'exterior' | 'movement'>) => {
  const fields = event.data === 'exterior' ? exteriorFields() : movementFields()
  self.postMessage(fields, { transfer: Object.values(fields).map(image => image.data.buffer) })
}
