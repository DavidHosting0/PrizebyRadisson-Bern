/**
 * Runs in the page world: the field "which rooms" next to the "assign" button is a UI5 Select made
 * by EMMA itself, so it looks and works like every other field there.
 * emma-room-list.ts says what it shows and hears what was chosen.
 */

const HOST_ID = 'prize-ra-assign-which';

type Field = {
  options: Array<{ key: string; text: string }>;
  selected: string;
  enabled: boolean;
  label: string;
};
type Ui5Item = { getKey: () => string; getText: () => string; setText: (text: string) => void };
type Ui5Select = {
  getItems: () => Ui5Item[];
  getSelectedKey: () => string;
  setSelectedKey: (key: string) => void;
  setEnabled: (enabled: boolean) => void;
  setTooltip: (text: string) => void;
  attachChange: (heard: () => void) => void;
  getDomRef: () => Element | null;
  placeAt: (host: Element, position: 'only') => void;
};
type Ui5Classes = [
  new (settings: { width: string; items: Ui5Item[] }) => Ui5Select,
  new (settings: { key: string; text: string }) => Ui5Item,
];
type Ui5Require = (names: string[], ready: (...classes: Ui5Classes) => void, failed?: () => void) => void;

let select: Ui5Select | null = null;
let field: Field | null = null;

function show() {
  const host = document.getElementById(HOST_ID);
  if (!select || !field || !host) return;
  for (const item of select.getItems()) {
    const text = field.options.find((option) => option.key === item.getKey())?.text;
    if (text && text !== item.getText()) item.setText(text);
  }
  if (select.getSelectedKey() !== field.selected) select.setSelectedKey(field.selected);
  select.setEnabled(field.enabled);
  select.setTooltip(field.label);
  // EMMA draws its toolbar anew now and then, and our place in it with it.
  const drawn = select.getDomRef();
  if (!drawn || !host.contains(drawn)) select.placeAt(host, 'only');
}

document.addEventListener('prize-ra-which', (event) => {
  field = (event as CustomEvent<Field>).detail;
  if (select) {
    show();
    return;
  }
  const load = (window as unknown as { sap?: { ui?: { require?: Ui5Require } } }).sap?.ui?.require;
  // Without an answer emma-room-list.ts shows a plain field.
  load?.(
    ['sap/m/Select', 'sap/ui/core/Item'],
    (Select, Item) => {
      if (!select && field) {
        const made = new Select({ width: '100%', items: field.options.map((option) => new Item(option)) });
        made.attachChange(() => {
          document.dispatchEvent(new CustomEvent('prize-ra-which-change', { detail: { key: made.getSelectedKey() } }));
        });
        select = made;
      }
      show();
    },
    () => undefined,
  );
});
