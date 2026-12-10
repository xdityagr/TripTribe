"""Text moderation for everything people write, and the operator's review queue.

screen(text) sorts text into "ok", "hold" (links: shown only to the writer until an operator
approves it) or "block" (abuse: refused). Posts that three accounts reported wait for review too.
The command line reviews held and reported posts, and held comments:

    python -m backend.moderate list
    python -m backend.moderate approve <post or comment id>
    python -m backend.moderate remove <post or comment id>
"""
import argparse
import json
import re
import sys
from .util import fail, now_us

# Abuse and slurs, English and common Hindi transliterations. Matched as whole words after
# folding look-alike characters, so place names that merely contain these letters pass.
# Words with an innocent meaning in Indian languages or as names (kutti, lund, randi) are left out.
BLOCKED = {
    "fuck", "fucker", "fucking", "motherfucker", "cunt", "bitch", "slut", "whore", "bastard", "dickhead",
    "asshole", "retard", "faggot", "nigger", "nigga", "kike", "tranny",
    "madarchod", "maderchod", "behenchod", "bhenchod", "benchod", "bhosdike", "bhosdi", "bhosda", "chutiya",
    "chutiye", "chodu", "gandu", "haramzada", "lavda", "bsdk",
}
FOLD = str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i"})
LINK = re.compile(r"https?://|www\.|\b[a-z0-9-]+\.(?:com|in|net|org|io|xyz|link|ly|me|co|app|site|shop|info|biz)\b",
                  re.I)


def words(text):
    folded = text.lower().translate(FOLD)
    folded = re.sub(r"(.)\1{2,}", r"\1\1", folded)  # fuuuuck -> fuuck
    tokens = re.findall(r"[a-z]+", folded)
    squeezed = {re.sub(r"(.)\1+", r"\1", t) for t in tokens}  # fuuck -> fuck
    spaced = "".join(t for t in tokens if len(t) == 1)  # f u c k
    return set(tokens) | squeezed | {spaced}


def screen(text):
    if not text:
        return "ok"
    if words(text) & BLOCKED:
        return "block"
    if LINK.search(text):
        return "hold"
    return "ok"


def check(*texts, links=True):
    """Refuse abusive text. Returns "pending" when a link means a person should look first.
    With links=False, a link is refused instead (names, bios)."""
    verdict = "visible"
    for text in texts:
        result = screen(text or "")
        if result == "block":
            fail("Please keep it kind. That wording isn't allowed on TripTribe.")
        if result == "hold":
            if not links:
                fail("Links and web addresses can't go here.")
            verdict = "pending"
    return verdict


def main():
    from . import app  # noqa: F401  (connects the store the server uses)
    from .store import db
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["list", "approve", "remove"])
    parser.add_argument("item", nargs="?")
    # Ids can start with "-" (they are URL-safe base64), so nothing after the action is an option.
    argv = sys.argv[1:]
    args = parser.parse_args(argv[:1] + ["--"] + argv[1:] if argv and not argv[0].startswith("-") else argv)
    with db() as c:
        if args.action == "list":
            for row in c.execute("select id, body from posts").fetchall():
                item = json.loads(row["body"])
                if item["review"] == "pending":
                    reports = c.execute("select count(*) as n from reports where post=? and created>?",
                                        (row["id"], item.get("cleared", 0))).fetchone()["n"]
                    print("post", row["id"], item["city"], item["kind"], item["date"], item["title"], item["text"],
                          f"(reported by {reports})" if reports else "")
            for row in c.execute("select id, post, body from comments where review=?", ("pending",)).fetchall():
                print("comment", row["id"], "on", row["post"], row["body"])
            return
        post = c.execute("select body from posts where id=?", (args.item,)).fetchone()
        comment = c.execute("select c.owner, c.review, p.owner as post_owner from comments c join posts p on p.id=c.post "
                            "where c.id=?", (args.item,)).fetchone()
        if not post and not comment:
            parser.error("Unknown post or comment")
        if comment:
            if args.action == "remove":
                c.execute("delete from comments where id=?", (args.item,))
                c.execute("delete from activity where kind=? and ref=?", ("comment", args.item))
            elif comment["review"] != "visible":
                from .social import notify
                c.execute("update comments set review=? where id=?", ("visible", args.item))
                notify(c, comment["post_owner"], "comment", comment["owner"], args.item)
            return
        if args.action == "remove":
            from .feed import delete_post
            delete_post(c, args.item)
        else:
            item = json.loads(post["body"])
            # Approved: shown again, and only reports made from now on count towards another review.
            # The people who reported it keep it hidden for themselves.
            item.update(review="visible", cleared=now_us())
            c.execute("update posts set body=? where id=?", (json.dumps(item), args.item))


if __name__ == "__main__":
    main()
