# 离线还原

在下载的仓库根目录执行以下步骤。需要 Python 3.9+ 和 patch。第一步按旧清单将文件复制到新目录并校验，后续命令在同一个终端执行。若任一步报错请停止。原始说明保留在 original 目录。

```sh
set -e
mkdir snapshot
for dir in archive docs sources versions
do
  find "$dir" -type f ! -name RESTORE.md ! -name '*.md.txt' -exec cp -n {} snapshot/ \;
done
cp archive/original/README.md.txt snapshot/README.md
cp archive/original/RESTORE.md.txt snapshot/RESTORE.md
cd snapshot
shasum -a 256 -c ARCHIVE.sha256
```

将纯文本源码快照解出到单独的空目录。在 macOS 也可将 python3 换为已有 Python 3 的完整路径。

```sh
set -e
mkdir extracted
for item in Sources-*.patch
do
  (cd extracted && patch -s -p1 < "../$item")
done
```

这里的 patch 文件只包含由空文件创建快照的指令，不是开发变更，不要对应用工作区打补丁。若系统只有 Git，可将上述整段替换为 `mkdir extracted && git apply --whitespace=nowarn --directory=extracted Sources-*.patch`。两种方式任选一种。

下面的命令先验证所有内容，再按清单恢复原有路径、文件权限和可用的修改时间。脚本不覆盖已存在的目录。创建时间、原容器校验值和原始记录始终以清单为准。

```sh
python3 - <<'PY'
import csv,hashlib,os,datetime
from pathlib import Path
from zoneinfo import ZoneInfo
out=Path("restored")
out.mkdir()
rows=list(csv.DictReader(open("MANIFEST.csv",encoding="utf-8",newline="")))
todo=[]
for row in rows:
    item,_,part=row["stored_as"].partition("#")
    src=Path("extracted")/part if part else Path(item)
    assert src.resolve().is_relative_to(Path.cwd().resolve())
    blob=src.read_bytes()
    assert hashlib.sha256(blob).hexdigest()==row["stored_sha256"],src
    path=out/row["path"].replace(".zip!/","-expanded/")
    assert path.resolve().is_relative_to(out.resolve())
    todo.append((row,path,blob))
for row,path,blob in todo:
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open("xb") as f:
        f.write(blob)
    if row["mode"]:
        path.chmod(int(row["mode"],8)&0o777)
    ns=row["mtime_ns"]
    if not ns and row["mtime"]:
        when=datetime.datetime.fromisoformat(row["mtime"].replace("Z","+00:00"))
        if when.tzinfo is None:
            when=when.replace(tzinfo=ZoneInfo("Australia/Sydney"))
        ns=round(when.timestamp()*1e9)
    if ns:
        os.utime(path,ns=(int(ns),int(ns)))
    assert hashlib.sha256(path.read_bytes()).hexdigest()==row["stored_sha256"]
print("Restored",len(todo))
PY
```

- 主要交付目录为 `restored/MVP/TreeWorkspace-v0.4`。V0.3 在 `restored/MVP/TreeLab-Fused`。0.2.1 复现副本及其基线在 `restored/MVP/TreeWorkspace` 与 `restored/MVP/baseline`。
- 原机快照位于 `restored/Early/TreeWorkspace`，早期交付物及 0.1、0.2 解包内容在 `restored/Early/outputs`。原实验脚本和检查副本在 `restored/Early/work`。Library 编号只在本清单内定位同名文件。
- ZIP 成员按首次出现的容器记录一次。重复容器通过 ORIGINAL-PACKAGES.csv 的 members_indexed_under 定位，不重建 ZIP 文件本身。ZIP 通用时间字段无时区，恢复时按来源所在地悉尼解释。文件库副本若没有修改时间，不猜测时间。
- 早期原项目 SHA256SUMS 可能引用未归档的环境模板。归档自身完整性以 ARCHIVE.sha256 及 MANIFEST.csv 的 stored_sha256 为准。交接中的本机路径已脱敏。无需执行源项目内任何命令。
