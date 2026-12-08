const triggerSelector = "[data-tooltip]";

function triggerFor(target) {
  return target instanceof Element ? target.closest(triggerSelector) : null;
}

// The embedded database explorer supplies native titles on its buttons.
function adoptButtonTitles() {
  const selector = "button[title]";
  const adopted = new WeakSet();
  const labels = new WeakMap();

  function adopt(button) {
    const title = button.getAttribute("title");
    if (title === null && adopted.has(button)) {
      delete button.dataset.tooltip;
      adopted.delete(button);
      if (labels.has(button) && button.getAttribute("aria-label") === labels.get(button)) {
        button.removeAttribute("aria-label");
      }
      labels.delete(button);
    }
    if (!title) return;

    const label = button.getAttribute("aria-label");
    if (!button.textContent.trim() && !button.hasAttribute("aria-labelledby") &&
        (label === null || label === labels.get(button))) {
      button.setAttribute("aria-label", title);
      labels.set(button, title);
    }
    button.dataset.tooltip = title;
    button.setAttribute("title", "");
    adopted.add(button);
  }

  function scan(node) {
    if (!(node instanceof Element)) return;
    if (node.matches(selector)) adopt(node);
    node.querySelectorAll(selector).forEach(adopt);
  }

  scan(document.body);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes" && record.target.matches("button")) {
        adopt(record.target);
      }
      record.addedNodes.forEach(scan);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["title"] });
}

export function installTooltips({ nativeButtonTitles = false } = {}) {
  if (nativeButtonTitles) adoptButtonTitles();

  const tooltip = document.createElement("div");
  tooltip.id = "condui-tooltip";
  tooltip.className = "condui-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  document.body.append(tooltip);

  let trigger = null;
  const observer = new MutationObserver(() => {
    const current = trigger;
    hide();
    show(current);
  });

  function hide() {
    if (!trigger) return;
    const descriptions = (trigger.getAttribute("aria-describedby") || "")
      .split(/\s+/).filter(id => id && id !== tooltip.id);
    if (descriptions.length) trigger.setAttribute("aria-describedby", descriptions.join(" "));
    else trigger.removeAttribute("aria-describedby");
    observer.disconnect();
    trigger = null;
    tooltip.hidden = true;
  }

  function show(element) {
    if (element === trigger) return;
    hide();

    const text = element?.dataset.tooltip?.trim();
    if (!text || !element.getClientRects().length) return;

    trigger = element;
    tooltip.textContent = text;
    tooltip.hidden = false;
    const rect = element.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tooltip;
    const margin = 8;
    const left = rect.left + (rect.width - width) / 2;
    const above = rect.top - height - margin;
    const top = above >= margin ? above : rect.bottom + margin;

    tooltip.style.left = Math.max(margin, Math.min(left, window.innerWidth - width - margin)) + "px";
    tooltip.style.top = Math.max(margin, Math.min(top, window.innerHeight - height - margin)) + "px";

    if (text !== element.getAttribute("aria-label")) {
      const description = element.getAttribute("aria-describedby");
      element.setAttribute("aria-describedby", description ? description + " " + tooltip.id : tooltip.id);
    }
    observer.observe(element, { attributes: true, attributeFilter: ["data-tooltip"] });
  }

  document.addEventListener("pointerover", event => {
    if (event.pointerType !== "touch") show(triggerFor(event.target));
  }, true);
  document.addEventListener("pointerout", event => {
    if (triggerFor(event.target) === trigger && triggerFor(event.relatedTarget) !== trigger) hide();
  }, true);
  document.addEventListener("focusin", event => {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) {
      show(triggerFor(event.target));
    }
  }, true);
  document.addEventListener("focusout", event => {
    if (event.target === trigger) hide();
  }, true);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") hide();
  }, true);
  document.addEventListener("pointerdown", hide, true);
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
  window.addEventListener("blur", hide);
}
