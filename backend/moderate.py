"""Operator-only local review of community posts, including tourist safety reports."""
import argparse
import json
from .app import db

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("action",choices=["list","approve","remove"])
    parser.add_argument("post",nargs="?")
    args=parser.parse_args()
    with db() as c:
        if args.action=="list":
            for row in c.execute("select id,body from posts"):
                item=json.loads(row["body"])
                if item["review"]=="pending":
                    print(row["id"],item["city"],item["kind"],item["date"],item["title"],item["text"])
            return
        row=c.execute("select body from posts where id=?",(args.post,)).fetchone()
        if not row: parser.error("Unknown post")
        if args.action=="remove": c.execute("delete from posts where id=?",(args.post,))
        else:
            item=json.loads(row["body"])
            item["review"]="visible"
            c.execute("update posts set body=? where id=?",(json.dumps(item),args.post))
if __name__=="__main__":
    main()
