/**
 * Finding the account tiles on Microsoft's "Pick an account" screen.
 *
 * Known markup (Entra sign-in): each tile is
 *   <div class="table" role="button" data-test-id="user@contoso.com">…</div>
 * inside #tilesHolder, next to an "Use another account" tile with no email.
 * When data-test-id is missing (UI change), fall back to any visible
 * role=button / role=listitem whose text contains exactly one email.
 */
(function (root) {
  const TILE_SELECTOR = '[role="button"], [role="listitem"]';

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest("[hidden], [aria-hidden='true']")) return false;
    const style = el.ownerDocument.defaultView.getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    return el.getClientRects().length > 0;
  }

  /** A visible password field means we are past the picker. */
  function hasVisiblePasswordField(doc) {
    return [...doc.querySelectorAll('input[type="password"]')].some(isVisible);
  }

  /**
   * Emails in an element's text, read one text node at a time. textContent
   * glues adjacent elements together ("Namexd.a@contoso.comSigned in"), which
   * would corrupt the match.
   */
  function textEmails(node) {
    const { extractEmails } = root.AAP;
    const found = new Set();
    const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      for (const e of extractEmails(t.nodeValue)) found.add(e);
    }
    return [...found];
  }

  /** @returns {{email: string, el: Element}[]} one entry per distinct email */
  function findAccountTiles(doc) {
    const { extractEmails } = root.AAP;
    const byEmail = new Map();
    const add = (email, el) => {
      if (email && el && isVisible(el) && !byEmail.has(email)) byEmail.set(email, el);
    };

    for (const node of doc.querySelectorAll("[data-test-id]")) {
      const emails = extractEmails(node.getAttribute("data-test-id"));
      if (emails.length !== 1) continue;
      add(emails[0], node.closest('[role="button"]') || node);
    }
    if (byEmail.size) return [...byEmail].map(([email, el]) => ({ email, el }));

    for (const node of doc.querySelectorAll(TILE_SELECTOR)) {
      const emails = textEmails(node);
      // A container holding several tiles has several emails: skip it.
      if (emails.length !== 1) continue;
      const inner = node.matches('[role="button"]') ? node : node.querySelector('[role="button"]') || node;
      add(emails[0], inner);
    }
    return [...byEmail].map(([email, el]) => ({ email, el }));
  }

  /** Tiles on screen, or [] when this does not look like the picker. */
  function findPickerTiles(doc) {
    if (hasVisiblePasswordField(doc)) return [];
    return findAccountTiles(doc);
  }

  const api = { findAccountTiles, findPickerTiles, hasVisiblePasswordField };
  root.AAP = Object.assign(root.AAP || {}, api);
})(typeof globalThis !== "undefined" ? globalThis : self);
