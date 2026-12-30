/** """设置保存后通知托盘和其他窗口刷新。""" */
import { events } from './bindings'

/** Notify desktop listeners after a successful save. */
export function onSettingsSave() {
    void events.configUpdatedEvent.emit().catch(console.error)
}
