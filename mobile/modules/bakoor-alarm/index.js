import { requireOptionalNativeModule } from "expo";

// Android only; elsewhere (iOS, the web preview) these do nothing.
const native = requireOptionalNativeModule("BakoorAlarm");

export const isAvailable = () => Boolean(native);
// Returns when the next alarm rings (ms), or 0 when none is set.
export const setAlarms = (alarms, labels) => native?.setAlarms(JSON.stringify(alarms), JSON.stringify(labels)) ?? 0;
export const clear = () => native?.clear();
