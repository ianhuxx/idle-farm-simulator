/* Workspace navigation is independent of the running simulation and selected map entity. */
(function (root) {
  "use strict";

  const groups = [
    ["Headquarters", [["estate", "Farm headquarters", "book"]]],
    [
      "Operations",
      [
        ["farm", "Farm map", "map"],
        ["orders", "County orders", "contract"],
        ["plan", "Field plan", "route"],
        ["supply", "Supplies", "box"],
      ],
    ],
    [
      "Farmstead",
      [
        ["agriculture", "Crops & livestock", "sprout"],
        ["roads", "Land & roads", "fence"],
        ["staff", "Crew", "haul"],
        ["equipment", "Equipment", "tool"],
      ],
    ],
    [
      "Business",
      [
        ["company", "Company", "book"],
        ["industry", "Industrial districts", "factory"],
        ["industry/schedule", "Production schedule", "contract"],
        ["market", "Market", "store"],
        ["ledger", "Finance", "ledger"],
        ["flow", "Flow report", "activity"],
      ],
    ],
  ];
  const tools = new Map(
    groups.flatMap(([, entries]) => entries.map(([id, name]) => [id, name])),
  );

  function create({
    put,
    esc,
    icon,
    route,
    go,
    onLayout,
    founding = () => false,
    managed = () => false,
  }) {
    const availableGroups = () => {
      if (founding()) return groups.slice(0, 1);
      return managed()
        ? groups.map(([title, entries]) => [
            title,
            entries.map((entry) =>
              entry[0] === "roads"
                ? ["estate/land", "Land packages", "fence"]
                : entry,
            ),
          ])
        : groups;
    };
    const panes = { left: true, right: true };
    let focused = false;
    let priorElement = null;
    const host = (id) => document.getElementById(id);
    const visible = (side) => !focused && panes[side];
    const focusButton = () =>
      host("workspace-view-controls")?.querySelector(
        '[data-ws-layout="focus"]',
      );

    function activeRoute() {
      const current = String(route() || "farm").replace(/^#/, "");
      if (managed() && ["estate/land", "roads"].includes(current))
        return "estate/land";
      if (/^industry\/[0-2]\/schedule(?:\/|$)/.test(current)) return "industry/schedule";
      const [key] = current.split("/");
      if (tools.has(key)) return key;
      return (
        {
          facility: "equipment",
          contract: "orders",
          plant: "industry",
          crewshop: "staff",
          inspect: "farm",
        }[key] || "farm"
      );
    }
    function desktop(active) {
      return (
        '<div class="workspace-browser"><h2 class="workspace-browser-title">Explorer</h2><div class="workspace-groups">' +
        availableGroups()
          .map(
            ([label, entries]) =>
              '<section class="workspace-group"><h3>' +
              esc(label) +
              "</h3><div>" +
              entries
                .map(
                  ([id, name, symbol]) =>
                    '<button type="button" class="workspace-link" data-workspace-route="' +
                    id +
                    '"' +
                    (id === active ? ' aria-current="page"' : "") +
                    ">" +
                    icon(symbol) +
                    "<span>" +
                    esc(name) +
                    "</span></button>",
                )
                .join("") +
              "</div></section>",
          )
          .join("") +
        "</div></div>"
      );
    }
    function compact(active) {
      return (
        '<label class="workspace-mobile"><span>Workspace</span><select data-workspace-select aria-label="Workspace tool">' +
        availableGroups()
          .map(
            ([label, entries]) =>
              '<optgroup label="' +
              esc(label) +
              '">' +
              entries
                .map(
                  ([id, name]) =>
                    '<option value="' +
                    id +
                    '"' +
                    (id === active ? " selected" : "") +
                    ">" +
                    esc(name) +
                    "</option>",
                )
                .join("") +
              "</optgroup>",
          )
          .join("") +
        "</select></label>"
      );
    }
    function paneButton(side, title, symbol, controls) {
      const shown = visible(side);
      return (
        '<button type="button" data-ws-layout="' +
        side +
        '" aria-label="' +
        title +
        '" aria-controls="' +
        controls +
        '" aria-expanded="' +
        shown +
        '" aria-pressed="' +
        shown +
        '" title="' +
        (shown ? "Hide " : "Show ") +
        title.toLowerCase() +
        '">' +
        icon(symbol) +
        "<span>" +
        title +
        "</span></button>"
      );
    }
    function toolbar(active) {
      return (
        compact(active) +
        '<div class="workspace-layout-actions" role="group" aria-label="Workspace layout">' +
        paneButton("left", "Browser", "book", "workspace-nav") +
        paneButton("right", "Inspector", "ledger", "workspace-dock") +
        '<button type="button" data-ws-layout="focus" aria-label="Focus" aria-controls="control-floor" aria-pressed="' +
        focused +
        '" aria-keyshortcuts="F" title="' +
        (focused ? "Exit" : "Enter") +
        ' map focus (F)">' +
        icon("expand") +
        "<span>Focus</span></button></div>"
      );
    }
    function render() {
      const floor = host("control-floor"),
        nav = host("workspace-nav"),
        bar = host("workspace-view-controls");
      if (!floor || !nav || !bar) return;
      const active = activeRoute();
      floor.classList.toggle("workspace-left-closed", !visible("left"));
      floor.classList.toggle("workspace-right-closed", !visible("right"));
      floor.classList.toggle("workspace-focus", focused);
      document.body.classList.toggle("workspace-focus", focused);
      put(nav, desktop(active));
      put(bar, toolbar(active));
      const select = bar.querySelector("[data-workspace-select]");
      if (select && select.value !== active) select.value = active;
    }
    function setFocus(on) {
      on = Boolean(on);
      if (focused === on) return;
      if (on) {
        const el = document.activeElement;
        priorElement = el?.closest(
          ".control-wing, #workspace-dock, #control-fleet, #shift-log",
        )
          ? el
          : null;
      }
      focused = on;
      render();
      if (on && priorElement) focusButton()?.focus({ preventScroll: true });
      if (!on) {
        if (
          priorElement?.isConnected &&
          priorElement.getClientRects().length &&
          !priorElement.disabled
        ) {
          priorElement.focus({ preventScroll: true });
        }
        priorElement = null;
      }
      onLayout?.();
    }
    function reveal(side) {
      if (!Object.hasOwn(panes, side)) return;
      if (!focused && panes[side]) return;
      focused = false;
      priorElement = null;
      panes[side] = true;
      render();
      onLayout?.();
    }
    function togglePane(side) {
      const wasShown = visible(side);
      focused = false;
      priorElement = null;
      panes[side] = !wasShown;
      render();
      onLayout?.();
    }
    function navigate(id) {
      if (!tools.has(id) && id !== "estate/land") return false;
      go(id);
      render();
      return true;
    }
    function click(button) {
      const target = button.dataset.workspaceRoute;
      if (target) return navigate(target);
      const layout = button.dataset.wsLayout;
      if (layout === "focus") {
        setFocus(!focused);
        return true;
      }
      if (layout === "left" || layout === "right") {
        togglePane(layout);
        return true;
      }
      return false;
    }
    function change(control) {
      if (!control.hasAttribute("data-workspace-select")) return false;
      control.blur();
      const handled = navigate(control.value);
      if (control.isConnected && control.getClientRects().length)
        control.focus({ preventScroll: true });
      return handled;
    }
    function keys(e) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target?.closest?.(
          "input,select,textarea,[contenteditable]:not([contenteditable=false])",
        ) ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        e.key.toLowerCase() === "f" ||
        (e.key === "Escape" &&
          focused &&
          !host("mapcard")?.classList.contains("expanded"))
      ) {
        e.preventDefault();
        e.stopPropagation();
        setFocus(e.key === "Escape" ? false : !focused);
        return;
      }
      const link = e.target?.closest?.("#workspace-nav [data-workspace-route]");
      if (!link || !["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key))
        return;
      const items = [
        ...host("workspace-nav").querySelectorAll("[data-workspace-route]"),
      ];
      const at = items.indexOf(link),
        last = items.length - 1;
      const index =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? last
            : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
              items.length;
      e.preventDefault();
      items[index].focus();
    }
    function reset() {
      panes.left = panes.right = true;
      focused = false;
      priorElement = null;
      render();
    }
    document.addEventListener("keydown", keys, true);
    return {
      render,
      click,
      change,
      reset,
      reveal,
      setFocus,
      isFocused: () => focused,
      destroy: () => document.removeEventListener("keydown", keys, true),
    };
  }
  root.FarmWorkspaceNav = { create };
})(typeof window !== "undefined" ? window : globalThis);
