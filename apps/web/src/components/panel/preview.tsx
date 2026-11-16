import type { ShadcnRoles } from "@color/engine";
import { DropdownMenu } from "radix-ui";
import { useMemo, useState, type CSSProperties } from "react";
import { useApp } from "@/components/app-context";
import { ThemeScope } from "@/components/panel/theme-scope";
import { Icon, MenuCheck } from "@/components/parts";
import { CHART_COUNT, chooseChart, chooseRole, previewRoles, rolePalettes, selectRoles, type Role, type SemanticRole } from "@/lib/roles";
import { hexOf } from "@/lib/table";

/** The variables of one semantic role, under names that do not depend on the role. */
const tone = (role: SemanticRole) =>
  ({
    "--tone-subtle": `var(--pv-${role}-subtle)`,
    "--tone-border": `var(--pv-${role}-border)`,
    "--tone-solid": `var(--pv-${role}-solid)`,
    "--tone-text": `var(--pv-${role}-text)`,
  }) as CSSProperties;

/** The token tiles. A tile names the shadcn/ui role that makes its color; the page background is no role. */
const tiles: readonly { token: string; role?: Role | number }[] = [
  { token: "background" },
  { token: "foreground", role: "neutral" },
  { token: "primary", role: "primary" },
  { token: "secondary", role: "neutral" },
  { token: "muted", role: "neutral" },
  { token: "accent", role: "neutral" },
  { token: "destructive", role: "destructive" },
  { token: "border", role: "neutral" },
  { token: "ring", role: "primary" },
  ...Array.from({ length: CHART_COUNT }, (_, i) => ({ token: `chart-${i + 1}`, role: i })),
];

/** A token tile: a menu of the palettes, to choose the palette of its role. */
function Tile({ token, role }: { token: string; role?: Role | number }) {
  const { result, resultConfig, config, roles, setRoles, mode } = useApp();
  const color = token.startsWith("chart-") ? `var(--pv-${token})` : `var(--${token})`;
  const body = (
    <>
      <i style={{ background: color }} />
      <span>{token}</span>
    </>
  );
  if (role === undefined || !result) return <div className="pv-tok">{body}</div>;
  const selection = selectRoles(result, roles);
  const current = typeof role === "number" ? selection.charts[role]?.name : selection[role]?.name;
  // A choice starts from the roles of the result. While the engine works on a newer config, the choice waits.
  const isStale = resultConfig !== config;
  const choose = (name: string): ShadcnRoles => (typeof role === "number" ? chooseChart(result, roles, role, name) : chooseRole(result, roles, role, name));
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild disabled={isStale || (typeof role === "number" && role > selection.charts.length)}>
        <button type="button" className="pv-tok" aria-label={`${token}: ${current ?? "no palette"}. Choose the palette`}>
          {body}
          <Icon name="chevron" size={10} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" collisionPadding={8} style={{ width: 180 }} sideOffset={4} align="start">
          <DropdownMenu.RadioGroup value={current ?? ""} onValueChange={(name) => setRoles(choose(name))}>
            {rolePalettes(result).map((palette) => (
              <DropdownMenu.RadioItem key={palette.name} value={palette.name}>
                <MenuCheck />
                <span className="sw" style={{ background: hexOf(palette, mode) }} />
                {palette.name}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const alerts: readonly { role: SemanticRole; title: string; text: string }[] = [
  { role: "negative", title: "Payment failed", text: "Your card was declined." },
  { role: "warning", title: "Storage almost full", text: "You use 92% of 10 GB." },
  { role: "positive", title: "Backup complete", text: "All files are safe." },
  { role: "info", title: "Version 4.2 is out", text: "See the changes." },
];

const channels = [
  { name: "Direct", value: 78 },
  { name: "Search", value: 56 },
  { name: "Social", value: 44 },
  { name: "Email", value: 30 },
  { name: "Referral", value: 22 },
];

const payouts: readonly { name: string; amount: string; status: string; role: SemanticRole }[] = [
  { name: "Blue Bottle", amount: "$24.10", status: "Paid", role: "positive" },
  { name: "Whole Foods", amount: "$88.42", status: "Pending", role: "warning" },
  { name: "Stripe", amount: "$1,200.00", status: "Failed", role: "negative" },
];

/**
 * The preview: shadcn/ui cards in the theme of the user, in the mode of the app.
 * The sample controls are real elements: a hover and the focus show the colors of these states. They have no effect.
 */
export function Preview() {
  const { result, roles: chosen, mode } = useApp();
  const [isOn, setIsOn] = useState(true);
  const roles = useMemo(() => (result ? previewRoles(result, chosen) : null), [result, chosen]);
  if (!result) return <p className="pv-empty">Calculating the colors…</p>;
  if (!roles) return <p className="pv-empty">No color has steps. Give a category one or more steps.</p>;
  const has = (role: SemanticRole) => roles.semantic[role] !== undefined;
  const live = has("positive") ? tone("positive") : undefined;
  return (
    <ThemeScope roles={roles} mode={mode} className="pv">
      <section aria-label="Preview">
        <div className="pv-card wide">
          <h4>shadcn/ui variables</h4>
          <div className="pv-toks">
            {tiles.map((tile) => (
              <Tile key={tile.token} {...tile} />
            ))}
          </div>
        </div>
        <div className="pv-cards">
          <div className="pv-col">
            <div className="pv-card">
              <div className="pv-row">
                <button type="button" className="pv-btn pri">
                  Button
                </button>
                <button type="button" className="pv-btn sec">
                  Secondary
                </button>
                <button type="button" className="pv-btn outl">
                  Outline
                </button>
              </div>
              <div className="pv-row">
                <span className="pv-bdg pri">Badge</span>
                <span className="pv-bdg sec">Secondary</span>
                <span className="pv-bdg outl">Outline</span>
                {live && (
                  <span className="pv-bdg tone" style={live}>
                    Live
                  </span>
                )}
              </div>
              <label className="pv-row">
                <button type="button" role="switch" className="pv-switch" aria-checked={isOn} onClick={() => setIsOn(!isOn)} />
                Two-factor authentication
              </label>
            </div>
            <div className="pv-card">
              <h4>Traffic by channel</h4>
              <p>Visitors in the last 30 days.</p>
              <div className="pv-bars" role="img" aria-label="Bar chart in the chart colors">
                {channels.map((channel, i) => (
                  <div key={channel.name} className="pv-bar">
                    <i style={{ height: `${channel.value}%`, background: `var(--pv-chart-${(i % roles.charts.length) + 1})` }} />
                    <span>{channel.name}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* Cancel is a reset button: it clears the fields. Send does nothing. */}
            <form className="pv-card" onSubmit={(event) => event.preventDefault()}>
              <h4>Send feedback</h4>
              <input className="pv-in" placeholder="Name" aria-label="Name" autoComplete="off" />
              <textarea className="pv-in tall" placeholder="Message" aria-label="Message" />
              <div className="pv-row">
                <button type="submit" className="pv-btn pri">
                  Send
                </button>
                <button type="reset" className="pv-btn outl">
                  Cancel
                </button>
              </div>
            </form>
          </div>
          <div className="pv-col">
            <div className="pv-card">
              <h4>Status</h4>
              {alerts
                .filter((alert) => has(alert.role))
                .map((alert) => (
                  <div key={alert.role} className="pv-al" style={tone(alert.role)}>
                    <i />
                    <div>
                      <b>{alert.title}</b>
                      <span>{alert.text}</span>
                    </div>
                  </div>
                ))}
            </div>
            <div className="pv-card">
              <h4>Recent payouts</h4>
              <div>
                {payouts.map((payout) => (
                  <div key={payout.name} className="pv-li">
                    <div>
                      <b>{payout.name}</b>
                      <span>{payout.amount}</span>
                    </div>
                    <span className={has(payout.role) ? "pv-bdg tone" : "pv-bdg sec"} style={has(payout.role) ? tone(payout.role) : undefined}>
                      {payout.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </ThemeScope>
  );
}
