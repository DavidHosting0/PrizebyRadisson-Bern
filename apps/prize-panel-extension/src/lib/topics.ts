import type { IconName } from '@/components/ui/Icon';

export type Tint = 'sky' | 'teal' | 'green' | 'amber' | 'orange' | 'rose' | 'violet' | 'plain';
export type Look = { icon: IconName; tint: Tint };

const find = (text: string, list: [RegExp, IconName, Tint][], other: Look): Look => {
  const hit = list.find(([words]) => words.test(text));
  return hit ? { icon: hit[1], tint: hit[2] } : other;
};

/** What a complaint is about, read from its words. */
export const complaintLook = (text: string) =>
  find(
    text,
    [
      [/wlan|wi-?fi|internet/i, 'wifi', 'sky'],
      [/lift|aufzug|elevator/i, 'elevator', 'violet'],
      [/klima|lüftung|air ?con/i, 'fan', 'teal'],
      [/laut|lärm|geräusch|noise|noisy|loud/i, 'noise', 'violet'],
      [/dusche|wasser|abfluss|bad\b|shower|water/i, 'shower', 'sky'],
      [/wc|toilette|toilet/i, 'toilet', 'sky'],
      [/heiz|kalt|warm|heiss|cold|hot\b/i, 'thermometer', 'orange'],
      [/schmutz|sauber|dreck|haare|staub|dirty|clean/i, 'broom', 'green'],
      [/rauch|geruch|stinkt|riecht|smell|smoke/i, 'smell', 'amber'],
      [/fernseh|tv\b/i, 'tv', 'violet'],
      [/bett|matratze|kissen|decke|bed\b|pillow/i, 'bed', 'rose'],
      [/schlüssel|karte|tür|key|door|lock/i, 'key', 'amber'],
      [/frühstück|essen|kaffee|breakfast/i, 'food', 'orange'],
      [/licht|lampe|light/i, 'bulb', 'amber'],
      [/park/i, 'car', 'teal'],
    ],
    { icon: 'flag', tint: 'rose' },
  );

/** A fitting picture for a lent item. */
export const loanLook = (name: string) =>
  find(
    name,
    [
      [/adapter/i, 'plugs', 'violet'],
      [/kabel|lade|charger|cable/i, 'charger', 'green'],
      [/schirm|umbrella/i, 'umbrella', 'sky'],
      [/bügel|iron|steamer/i, 'shirt', 'orange'],
      [/föhn|fön|dryer/i, 'hairDryer', 'rose'],
      [/baby|kinder|crib|cot/i, 'baby', 'rose'],
      [/schlüssel|key/i, 'key', 'amber'],
      [/spiel|game|konsole/i, 'game', 'teal'],
    ],
    { icon: 'box', tint: 'amber' },
  );
