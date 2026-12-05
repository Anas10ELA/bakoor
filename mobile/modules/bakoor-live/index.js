import { requireOptionalNativeModule } from "expo";

// Android only; elsewhere (iOS, the web preview) these do nothing.
const native = requireOptionalNativeModule("BakoorLive");

export const isAvailable = () => Boolean(native);
export const start = (segments, channelName) => native?.start(JSON.stringify(segments), channelName) ?? false;
export const stop = () => native?.stop();
