import { requireOptionalNativeModule } from "expo";

// Android only; elsewhere (iOS, the web preview) these do nothing.
const native = requireOptionalNativeModule("BakoorDnd");

export const isAvailable = () => Boolean(native);
export const hasAccess = () => native?.hasAccess() ?? false;
export const openAccessSettings = () => native?.openAccessSettings() ?? false;
export const start = (untilMs) => native?.start(untilMs) ?? false;
export const stop = () => native?.stop();
