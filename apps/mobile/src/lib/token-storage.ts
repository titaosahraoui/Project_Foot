import { phoneStorage } from "./phone-storage";

const refreshToken = phoneStorage("fc_refresh_token");

export const saveRefreshToken = refreshToken.save;
export const getRefreshToken = refreshToken.read;
export const clearRefreshToken = refreshToken.clear;
