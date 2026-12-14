// TypeScript 6 checks side-effect imports such as App.tsx's `import "./global.css"` (TS2882).
// expo/types declares `*.css`, but Expo 58 doesn't write expo-env.d.ts for this app.
/// <reference types="expo/types" />

// RNR's input.tsx and textarea.tsx destructure NativeWind's placeholderClassName,
// which Uniwind's TextInputProps don't declare (founded-labs/react-native-reusables#532).
declare module "react-native" {
  interface TextInputProps {
    placeholderClassName?: string;
  }
}

export {};
