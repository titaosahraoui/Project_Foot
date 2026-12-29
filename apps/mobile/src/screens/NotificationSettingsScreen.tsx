import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Panel, StatusChip } from "@/components/stadium";
import type { UpdatePushSwitchesDto } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Linking, Platform, ScrollView, Text, View } from "react-native";
import { PushSwitches } from "../components/notifications";
import { api } from "../lib/api";
import { pushView, type PushState } from "../lib/push";
import { queryKeys } from "../lib/query-keys";
import { usePushSettings, usePushState, useTurnOnNotifications } from "../lib/use-push";
import { FONT } from "../theme/font-names";

const PROBLEM = { title: "Couldn't change that", message: "Check your connection and try again." };

/** Android reads the live region. */
function announce(message: string) {
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

/**
 * Profile → Notifications: whether this phone gets pushes, the one way to change that, and the
 * Player's three switches. The switches work only while notifications are on.
 */
export function NotificationSettingsScreen() {
  const queryClient = useQueryClient();
  const state = usePushState();
  const settings = usePushSettings();
  const { asking, turnOn } = useTurnOnNotifications();

  // iOS is told when the state changes, not when it first shows.
  const said = React.useRef<PushState | null>(null);
  React.useEffect(() => {
    if (state === "checking" || state === "unreachable") return;
    const view = pushView(state);
    if (said.current && said.current !== state) announce(`${view.word}. ${view.detail}`);
    said.current = state;
  }, [state]);

  const change = useMutation({
    mutationKey: queryKeys.pushSettings,
    // One after the other, so the API's last answer is the latest choice.
    scope: { id: "pushSettings" },
    mutationFn: (changed: UpdatePushSwitchesDto) => api.updatePushSwitches(changed),
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.pushSettings });
      queryClient.setQueryData(queryKeys.pushSettings, saved);
    },
    onError: () => {
      announce(`${PROBLEM.title}. ${PROBLEM.message}`);
    },
  });
  // Shown over what is saved while they are on their way. One that fails is simply gone.
  const changing = useMutationState({
    filters: { mutationKey: queryKeys.pushSettings, status: "pending" },
    select: (mutation) => mutation.state.variables as UpdatePushSwitchesDto,
  });

  if (state === "checking") return <ScreenState state="loading" />;
  if (state === "unreachable") return <ScreenState state="error" onRetry={() => void settings.refetch()} />;

  const view = pushView(state);
  const isOn = state === "on";

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 18 }}
    >
      <Panel title="On this phone">
        <View accessibilityLiveRegion="polite" collapsable={false} style={{ gap: 10 }}>
          <StatusChip word={view.word} icon={isOn ? Bell : BellOff} tone={isOn ? "good" : "neutral"} />
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
            {view.detail}
          </Text>
        </View>
        {view.action === "turnOn" ? (
          <Button variant="lime" label="Turn on notifications" haptic="none" busy={asking} onPress={() => void turnOn()} />
        ) : view.action === "settings" ? (
          <Button
            variant="outline"
            label="Open settings"
            onPress={() => void Linking.openSettings().catch(() => undefined)}
          />
        ) : null}
      </Panel>

      {settings.data && state !== "soon" ? (
        <Panel title="What it tells you">
          <PushSwitches
            switches={Object.assign({}, settings.data.switches, ...changing)}
            disabled={!isOn}
            onChange={(group, on) => change.mutate({ [group]: on })}
          />
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
            Everything still comes to your Inbox, behind the bell on Home.
          </Text>
          <ApiProblem {...(change.isError ? PROBLEM : {})} />
        </Panel>
      ) : null}
    </ScrollView>
  );
}
