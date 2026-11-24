rule hp_T1091_autorun_dropper
{
    meta:
        description = "autorun.inf that launches a script or shortcut instead of a program"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1091/"
        technique = "T1091"
        scope = "file"
        severity = "high"
    strings:
        $s1 = "[autorun]" ascii nocase
        $s2 = "shellexecute=" ascii nocase
        $s3 = "open=" ascii nocase
        $t1 = ".lnk" ascii nocase
        $t2 = ".vbs" ascii nocase
        $t3 = ".js" ascii nocase
        $t4 = ".cmd" ascii nocase
    condition:
        $s1 and $s2 and 1 of ($t*) and filesize < 64KB
}

/*
  A legitimate autorun file points at a signed installer with an open= line. One
  that hands off to a shortcut or script is the replication primitive.

  Tuning
  - Scan removable volumes when they are mounted, and the user's temp and download
    folders for staged copies.
  - Autorun is disabled by default on modern Windows for a reason; if your estate
    still honours it, fix that before relying on this rule.
*/
