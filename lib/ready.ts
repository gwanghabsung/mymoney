"use client";

import { createContext, useContext } from "react";

/** 로그인과 기본 데이터 준비가 끝났는지. 끝나기 전에는 데이터를 부르지 않는다. */
export const ReadyContext = createContext(false);
export const useReady = () => useContext(ReadyContext);
