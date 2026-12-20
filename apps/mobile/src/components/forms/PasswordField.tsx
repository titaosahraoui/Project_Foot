import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import * as React from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { FormField } from "./FormField";

/** The kit Input types its ref as both of the TextInput types React Native 0.88 exposes. */
export type InputRef = TextInput & React.ComponentRef<typeof TextInput>;

/**
 * A password field with its Show/Hide toggle. It names the input on both platforms (iOS needs
 * `accessibilityLabel`, Android `aria-labelledby`) and shows the error state on the border.
 * `children` render under the input, inside the field, for hints such as a rule.
 */
function PasswordField({
  label = "Password",
  nativeID,
  value,
  onChangeText,
  error,
  inputRef,
  placeholder,
  autoComplete,
  textContentType,
  onSubmitEditing,
  children,
}: {
  label?: string;
  nativeID: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  inputRef?: React.Ref<InputRef>;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
  textContentType: "password" | "newPassword";
  onSubmitEditing: () => void;
  children?: React.ReactNode;
}) {
  const [shown, setShown] = React.useState(false);
  return (
    <FormField label={label} nativeID={nativeID} error={error}>
      <View>
        <Input
          ref={inputRef}
          aria-labelledby={nativeID}
          accessibilityLabel={Platform.OS === "ios" ? label : undefined}
          aria-invalid={error ? true : undefined}
          className={cn("h-auto min-h-12 pr-20", error && "border-destructive")}
          placeholder={placeholder}
          placeholderTextColorClassName="accent-muted-foreground"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          textContentType={textContentType}
          secureTextEntry={!shown}
          returnKeyType="done"
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmitEditing}
        />
        <Pressable
          role="button"
          className="absolute right-1 top-0.5 min-h-11 min-w-11 items-center justify-center px-3 active:opacity-70"
          accessibilityLabel={shown ? "Hide password" : "Show password"}
          onPress={() => setShown((current) => !current)}
        >
          <Text className="font-sans-medium text-sm">{shown ? "Hide" : "Show"}</Text>
        </Pressable>
      </View>
      {children}
    </FormField>
  );
}

export { PasswordField };
