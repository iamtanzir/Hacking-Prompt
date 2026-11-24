rule hp_T1574_java_agent_manifest
{
    meta:
        description = "JAR manifest declaring a Java agent entry point"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1574/"
        technique = "T1574"
        scope = "file"
        severity = "medium"
    strings:
        $p1 = "Premain-Class" ascii
        $p2 = "Agent-Class" ascii
        $p3 = "Can-Retransform-Classes" ascii
        $z1 = { 50 4b 03 04 }
        $z2 = { 50 4b 05 06 }
    condition:
        $z1 at 0 and 1 of ($p1, $p2)
}

/*
  A licence patch delivered as an agent is a JAR with an agent manifest. Archive
  entries are usually deflated, so scan JARs uncompressed (yarac -d) or scan the
  extracted manifest; the rule as written matches stored entries and manifest text
  in memory.

  Tuning
  - Profilers, APM agents and OpenTelemetry instrumentation all declare these
    keys. Keep a hash allowlist of approved agents and alert on the difference.
  - Pair with the T1574 Sigma rule on the launch argument; the manifest alone says
    what a file could do, not that it ran.
*/
