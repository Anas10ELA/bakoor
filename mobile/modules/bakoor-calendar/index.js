import { requireOptionalNativeModule } from "expo";

// Android only; elsewhere (iOS, the web preview) these do nothing.
const native = requireOptionalNativeModule("BakoorCalendar");

export const isAvailable = () => Boolean(native);
export const getAccess = async () => (native ? native.getAccess() : { status: "undetermined", granted: false });
export const requestAccess = async () => (native ? native.requestAccess() : { status: "denied", granted: false });
export const busyBetween = async (fromMs, toMs) => (native ? native.busyBetween(fromMs, toMs) : []);
