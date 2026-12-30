/** """仅打开生词本时加载弹窗及复习工具。""" */
import { useState } from 'react'
import { Modal } from 'baseui-sd/modal'
import Vocabulary from '../Vocabulary'

interface Props {
    close: () => void
    insert: (text: string, highlights: string[]) => void
}

/** Retain the article and word review modes. */
export default function WordBook({ close, insert }: Props) {
    const [type, setType] = useState<'vocabulary' | 'article'>('vocabulary')
    return (
        <Modal isOpen onClose={close} size='auto' closeable={false} autoFocus>
            <Vocabulary onCancel={close} onTypeChange={setType} onInsert={insert} type={type} />
        </Modal>
    )
}
