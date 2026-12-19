import { Text } from "@/components/ui/text";
import * as React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Backdrop, Entrance, Panel } from "../stadium";
import { LogoLockup } from "../brand";

/**
 * Sign in and Register on the stadium at night: the mark, a big Barlow title with one line under
 * it, then the form on a raised panel. The keyboard pushes the page up and the page still scrolls.
 */
export function FloodlitPage({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      {/* SafeAreaView ignores className on native, so it takes style. */}
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="grow justify-center gap-7 px-5 py-8"
          >
            <Entrance style={{ gap: 18 }}>
              <LogoLockup size={44} />
              <View className="gap-1">
                <Text accessibilityRole="header" className="font-heading text-foreground text-[44px] leading-[48px]">
                  {title}
                </Text>
                <Text className="text-muted-foreground text-base">{subtitle}</Text>
              </View>
            </Entrance>
            <Entrance index={1}>
              <Panel>{children}</Panel>
            </Entrance>
            {footer}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
