import { PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { MatchReplyAnswer } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { Check } from "lucide-react-native";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

const ANSWERS: { answer: MatchReplyAnswer; word: string }[] = [
  { answer: "IN", word: "In" },
  { answer: "OUT", word: "Out" },
];

/** In or Out, as two radios. The chosen one is white with a check, never lime. */
function ReplyChoice({
  label,
  answer,
  onAnswer,
}: {
  /** The question, for screen readers. */
  label: string;
  /** Null before an answer. */
  answer: MatchReplyAnswer | null;
  onAnswer: (answer: MatchReplyAnswer) => void;
}) {
  return (
    <View role="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", gap: 10 }}>
      {ANSWERS.map((option) => {
        const on = option.answer === answer;
        const tint = on ? colors.bgBase : colors.textPrimary;
        return (
          <PressBounce
            key={option.answer}
            role="radio"
            accessibilityLabel={option.word}
            accessibilityHint={label}
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => {
              if (!on) onAnswer(option.answer);
            }}
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: 14,
              borderWidth: 1,
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              justifyContent: "center",
              borderColor: on ? colors.textPrimary : colors.borderStrong,
              backgroundColor: on ? colors.textPrimary : stadium.fillFaint,
            }}
          >
            {on ? <Icon as={Check} aria-hidden color={tint} size={18} /> : null}
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: tint }}>{option.word}</Text>
          </PressBounce>
        );
      })}
    </View>
  );
}

export { ReplyChoice };
