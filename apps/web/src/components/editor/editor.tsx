import { Categories } from "./categories";
import { Backgrounds, Options } from "./options";
import { PaletteList } from "./palette-list";
import { Presets } from "./presets";

/** The controls for the full config. */
export function Editor() {
  return (
    <div className="flex flex-col gap-10 p-4 pb-16">
      <Presets />
      <PaletteList />
      <Categories />
      <Backgrounds />
      <Options />
    </div>
  );
}
