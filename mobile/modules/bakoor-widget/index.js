import { requireOptionalNativeModule } from "expo";

// Android only; elsewhere (iOS, the web preview) these do nothing.
const native = requireOptionalNativeModule("BakoorWidget");

export const isAvailable = () => Boolean(native);
export const update = (data) => native?.update(JSON.stringify(data)) ?? 0;
export const clear = () => native?.clear();
