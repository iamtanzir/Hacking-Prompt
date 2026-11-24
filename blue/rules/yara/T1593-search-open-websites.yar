rule hp_T1593_collection_tool_artefacts
{
    meta:
        description = "Output and configuration files from open-source collection tools"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1593/"
        technique = "T1593"
        scope = "file"
        severity = "low"
    strings:
        $t1 = "theHarvester" ascii wide nocase
        $t2 = "maltego" ascii wide nocase
        $t3 = "SpiderFoot" ascii wide nocase
        $t4 = "recon-ng" ascii wide nocase
        $o1 = "hosts found" ascii nocase
        $o2 = "unique email addresses" ascii nocase
    condition:
        1 of ($t*) and 1 of ($o*)
}

/*
  Collection tooling writes result files, and those files name the tool.

  Tuning
  - On a workstation this is a policy question, not an incident. On a server with
    no research role it is worth a look.
  - Public-data collection is lawful in most places; keep the severity low and
    avoid treating curiosity as intrusion.
*/
