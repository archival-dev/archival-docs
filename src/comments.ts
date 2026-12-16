// Comments for the updates feed and the update detail pages, backed by the
// carrier in carriers/comments. A thread merges comments posted here by
// passkey accounts with replies from the fediverse and webmentions from other
// sites. Counts on the feed come from one batched request; a thread is only
// fetched once its section nears the viewport.

import {
  account,
  asUser,
  changeName,
  initAccount,
  read,
  requireAccount,
  signOut,
  type User,
} from "./account";
import { track } from "./analytics";
import { pageLocale, plural, t } from "./t";

type Source = "local" | "fediverse" | "webmention";

interface Author {
  name: string;
  url: string | null;
  handle: string | null;
  icon: string | null;
}

interface Comment {
  id: string;
  parentId: string | null;
  source: Source;
  role: "reader" | "team";
  author: Author;
  authorId: number | null;
  body: string | null;
  html: string | null;
  url: string | null;
  createdAt: string;
  replies: Comment[];
}

interface Thread {
  count: number;
  account: { handle: string; url: string } | null;
  reactions: { likes: number; boosts: number; mentions: number };
  comments: Comment[];
}

const sourceLabel = (source: Source) =>
  source === "local" ? "" : t(`comments.source.${source}`);

const initials = (name: string) =>
  name
    .replace(/^@/, "")
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** Stable per name, so the same commenter keeps the same avatar colour. */
const hue = (name: string) => {
  let total = 0;
  for (let i = 0; i < name.length; i += 1) {
    total = (total * 31 + name.charCodeAt(i)) % 360;
  }
  return total;
};

const shortDate = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(pageLocale, {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  });
};

const isHttp = (value: string | null): value is string =>
  !!value && /^https?:\/\//i.test(value);

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "em",
  "strong",
  "b",
  "i",
  "u",
  "s",
  "del",
  "ul",
  "ol",
  "li",
  "blockquote",
  "code",
  "pre",
  "a",
  "span",
]);

/**
 * Archival already reduces remote content to a handful of tags before it
 * keeps it. This keeps the page to the same list on the way in, so a reply
 * carries only text and links.
 */
const sanitize = (html: string) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = document.createDocumentFragment();
  const copy = (from: Node, to: Node) => {
    from.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(node.textContent ?? ""));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = (node as Element).tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        copy(node, to);
        return;
      }
      const el = document.createElement(tag);
      if (tag === "a") {
        const href = (node as Element).getAttribute("href");
        if (isHttp(href)) {
          el.setAttribute("href", href);
          el.setAttribute("rel", "nofollow noopener noreferrer");
          el.setAttribute("target", "_blank");
        }
      }
      copy(node, el);
      to.appendChild(el);
    });
  };
  copy(doc.body, out);
  return out;
};

const avatar = (author: Author, extraClass = "") => {
  const el = document.createElement("span");
  el.className = `comment-avatar ${extraClass}`.trim();
  el.style.setProperty("--comment-hue", String(hue(author.name)));
  el.setAttribute("aria-hidden", "true");
  if (isHttp(author.icon)) {
    const img = document.createElement("img");
    img.src = author.icon;
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      img.remove();
      el.textContent = initials(author.name);
    });
    el.appendChild(img);
  } else {
    el.textContent = initials(author.name);
  }
  return el;
};

export const setupCommentCounts = () => {
  const targets = Array.from(
    document.querySelectorAll<HTMLElement>("[data-comment-count]"),
  );
  if (!targets.length) return;

  const slugs = Array.from(
    new Set(targets.map((el) => el.dataset.commentSlug ?? "").filter(Boolean)),
  );
  if (!slugs.length) return;

  void (async () => {
    try {
      const { counts } = await read<{ counts: Record<string, number> }>(
        "counts",
        { slugs: slugs.join(",") },
      );
      targets.forEach((el) => {
        const count = counts[el.dataset.commentSlug ?? ""] ?? 0;
        if (!count) return;
        el.textContent = plural("comments.count", count);
        el.hidden = false;
      });
    } catch {
      // The feed reads fine without counts.
    }
  })();
};

export const setupCommentThread = () => {
  const root = document.querySelector<HTMLElement>("[data-comments]");
  const slug = root?.dataset.commentsSlug;
  if (!root || !slug) return;

  const list = root.querySelector<HTMLElement>("[data-comments-list]")!;
  const status = root.querySelector<HTMLElement>("[data-comments-status]")!;
  const total = root.querySelector<HTMLElement>("[data-comments-total]")!;
  const reactions = root.querySelector<HTMLElement>(
    "[data-comments-reactions]",
  )!;
  const fediverse = root.querySelector<HTMLElement>(
    "[data-comments-fediverse]",
  )!;
  const form = root.querySelector<HTMLFormElement>("[data-comment-form]")!;
  const youAvatar = form.querySelector<HTMLElement>("[data-comment-you]")!;
  const note = form.querySelector<HTMLElement>("[data-account-note]")!;
  const noteName = form.querySelector<HTMLElement>("[data-account-name]")!;
  const signedOutNote = form.querySelector<HTMLElement>(
    "[data-account-signed-out]",
  )!;
  const bodyField = form.querySelector<HTMLTextAreaElement>(
    "[data-comment-body]",
  )!;
  const post = form.querySelector<HTMLButtonElement>("[data-comment-post]")!;
  const error = form.querySelector<HTMLElement>("[data-comment-error]")!;
  const replyTo = form.querySelector<HTMLElement>("[data-comment-reply-to]")!;
  const replyToName = form.querySelector<HTMLElement>(
    "[data-comment-reply-name]",
  )!;
  const cancelReply = form.querySelector<HTMLButtonElement>(
    "[data-comment-reply-cancel]",
  )!;

  let count = 0;
  let parentId: string | null = null;

  form.hidden = false;

  const setCount = (next: number) => {
    count = next;
    total.textContent = count ? ` · ${count}` : "";
  };

  const renderYou = () => {
    const user = account.user;
    youAvatar.classList.toggle("is-empty", !user);
    youAvatar.style.setProperty("--comment-hue", String(hue(user?.name ?? "")));
    youAvatar.textContent = user ? initials(user.name) : "?";
    note.hidden = !user;
    signedOutNote.hidden = !!user;
    noteName.textContent = user?.name ?? "";
    list
      .querySelectorAll<HTMLElement>("[data-comment-remove]")
      .forEach((button) => {
        button.hidden = !canRemove(Number(button.dataset.commentAuthor), user);
      });
  };
  account.onChange(renderYou);
  form
    .querySelector("[data-account-rename]")
    ?.addEventListener("click", () => void changeName());
  form
    .querySelector("[data-account-signout]")
    ?.addEventListener("click", () => void signOut());

  const growBody = () => {
    bodyField.style.height = "auto";
    bodyField.style.height = `${bodyField.scrollHeight}px`;
  };
  bodyField.addEventListener("input", growBody);

  const canRemove = (authorId: number | null, user: User | null) =>
    !!user &&
    authorId !== null &&
    (user.role === "team" || user.id === authorId);

  const renderAuthor = (comment: Comment) => {
    const { author } = comment;
    const name = document.createElement(isHttp(author.url) ? "a" : "span");
    name.className = "comment-author";
    name.textContent = author.name;
    if (name instanceof HTMLAnchorElement) {
      name.href = author.url!;
      name.rel = "nofollow noopener noreferrer";
      name.target = "_blank";
      if (author.handle) name.title = author.handle;
    }
    return name;
  };

  const renderComment = (comment: Comment, depth = 0) => {
    const item = document.createElement("li");
    item.className = `comment comment--${comment.source}`;
    item.dataset.commentId = comment.id;
    if (comment.role === "team") item.classList.add("is-team");

    const head = document.createElement("div");
    head.className = "comment-head";
    head.appendChild(avatar(comment.author));
    head.appendChild(renderAuthor(comment));

    const label = sourceLabel(comment.source);
    if (label) {
      const source = document.createElement("span");
      source.className = "comment-source";
      source.textContent = label;
      head.appendChild(source);
    }

    const time = document.createElement(isHttp(comment.url) ? "a" : "time");
    time.className = "comment-date";
    time.textContent = shortDate(comment.createdAt);
    time.title = new Date(comment.createdAt).toLocaleString(pageLocale);
    if (time instanceof HTMLAnchorElement) {
      time.href = comment.url!;
      time.rel = "nofollow noopener noreferrer";
      time.target = "_blank";
    } else {
      (time as HTMLTimeElement).dateTime = comment.createdAt;
    }
    head.appendChild(time);
    item.appendChild(head);

    const bubble = document.createElement("div");
    bubble.className = "comment-bubble";
    if (comment.html !== null) {
      bubble.classList.add("is-html");
      bubble.appendChild(sanitize(comment.html));
    } else {
      // textContent, so a comment can never introduce markup.
      bubble.textContent = comment.body ?? "";
    }
    item.appendChild(bubble);

    const actions = document.createElement("div");
    actions.className = "comment-actions";
    if (depth === 0) {
      const reply = document.createElement("button");
      reply.type = "button";
      reply.className = "comment-reply";
      reply.textContent = t("comments.reply");
      reply.addEventListener("click", () =>
        startReply(comment.id, comment.author.name, item),
      );
      actions.appendChild(reply);
    }
    if (comment.source === "local") {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "comment-remove";
      remove.dataset.commentRemove = "";
      remove.dataset.commentAuthor = String(comment.authorId);
      remove.textContent = t("comments.remove");
      remove.hidden = !canRemove(comment.authorId, account.user);
      remove.addEventListener("click", () => void removeComment(comment, item));
      actions.appendChild(remove);
    }
    item.appendChild(actions);

    if (depth === 0) {
      const replies = document.createElement("ol");
      replies.className = "comment-replies";
      replies.dataset.commentReplies = "";
      comment.replies.forEach((child) =>
        replies.appendChild(renderComment(child, depth + 1)),
      );
      item.appendChild(replies);
    }

    return item;
  };

  const removeComment = async (comment: Comment, item: HTMLElement) => {
    if (!window.confirm(t("comments.remove_confirm"))) return;
    try {
      const { removed } = await asUser<{ removed: number }>("remove", {
        id: comment.id,
      });
      if (form.parentElement === item || item.contains(form)) endReply();
      item.remove();
      setCount(Math.max(0, count - removed));
      if (!list.children.length) status.textContent = t("comments.none");
    } catch (thrown) {
      error.textContent =
        thrown instanceof Error ? thrown.message : t("comments.failed");
    }
  };

  const startReply = (id: string, author: string, item: HTMLElement) => {
    parentId = id;
    replyToName.textContent = author;
    replyTo.hidden = false;
    (item.querySelector("[data-comment-replies]") ?? item).after(form);
    form.classList.add("is-replying");
    bodyField.focus();
  };

  const endReply = () => {
    parentId = null;
    replyTo.hidden = true;
    form.classList.remove("is-replying");
    root.appendChild(form);
  };
  cancelReply.addEventListener("click", endReply);

  const insert = (comment: Comment) => {
    if (comment.parentId === null) {
      list.appendChild(renderComment(comment));
      return;
    }
    const parent = Array.from(
      list.querySelectorAll<HTMLElement>("[data-comment-id]"),
    ).find((el) => el.dataset.commentId === comment.parentId);
    const replies = parent?.querySelector<HTMLElement>(
      "[data-comment-replies]",
    );
    if (replies) replies.appendChild(renderComment(comment, 1));
    else list.appendChild(renderComment(comment));
  };

  const renderReactions = (thread: Thread) => {
    const parts = [
      thread.reactions.likes &&
        plural("comments.likes", thread.reactions.likes),
      thread.reactions.boosts &&
        plural("comments.boosts", thread.reactions.boosts),
      thread.reactions.mentions &&
        plural("comments.mentions", thread.reactions.mentions),
    ].filter((part): part is string => typeof part === "string");
    reactions.textContent = parts.join(" · ");
    reactions.hidden = !parts.length;

    if (thread.account) {
      const [before, after = ""] = t("comments.fediverse").split("{handle}");
      fediverse.replaceChildren(
        before,
        Object.assign(document.createElement("code"), {
          textContent: thread.account.handle,
        }),
        after,
      );
      fediverse.hidden = false;
    }
  };

  const load = async () => {
    try {
      const thread = await read<Thread>("thread", { slug });
      list.replaceChildren(
        ...thread.comments.map((comment) => renderComment(comment)),
      );
      setCount(thread.count);
      renderReactions(thread);
      status.textContent = thread.count ? "" : t("comments.none");
    } catch {
      status.textContent = t("comments.load_failed");
    }
  };

  const send = async () => {
    try {
      await requireAccount("comment", post.closest(".comment-form-send"));
      const { comment } = await asUser<{ comment: Comment }>("comment", {
        slug,
        body: bodyField.value,
        parentId,
      });
      endReply();
      insert(comment);
      setCount(count + 1);
      status.textContent = "";
      bodyField.value = "";
      growBody();
      track("update-comment-post");
    } catch (thrown) {
      const message =
        thrown instanceof Error ? thrown.message : t("comments.post_failed");
      if (message !== "Not signed in.") error.textContent = message;
    } finally {
      post.disabled = false;
    }
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    error.textContent = "";
    if (!bodyField.value.trim()) {
      error.textContent = t("comments.empty");
      return;
    }
    post.disabled = true;
    void send();
  });

  bodyField.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  renderYou();
  void initAccount();

  let loaded = false;
  const loadOnce = () => {
    if (loaded) return;
    loaded = true;
    void load();
  };

  if (
    window.location.hash === "#comments" ||
    !("IntersectionObserver" in window)
  ) {
    loadOnce();
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      loadOnce();
    },
    { rootMargin: "400px 0px" },
  );
  observer.observe(root);
};
