rule hp_T1573_hardcoded_tls_material
{
    meta:
        description = "Binary carrying a hardcoded private key or default TLS certificate"
        author = "Hacking-Prompt blue team"
        date = "2026-11-24"
        reference = "https://attack.mitre.org/techniques/T1573/"
        technique = "T1573"
        scope = "file"
        severity = "medium"
    strings:
        $k1 = "-----BEGIN RSA PRIVATE KEY-----" ascii
        $k2 = "-----BEGIN PRIVATE KEY-----" ascii
        $c1 = "CN=localhost" ascii wide
        $c2 = "CN=localhost.localdomain" ascii wide
        $b1 = "beacon_ssl" ascii
        $b2 = "Meterpreter" ascii wide nocase
    condition:
        uint16(0) == 0x5a4d and (($k1 or $k2) and 1 of ($c1, $c2)) or 1 of ($b1, $b2)
}

/*
  An implant that speaks TLS without a public CA has to carry its own material,
  and the default self-signed identity is reused across builds.

  Tuning
  - Some legitimate appliances embed a development certificate. Check the
    signature and the deployment path before escalating.
  - Traffic-side detection (T1573 Sigma, JA3) is more durable than file material,
    because a rebuilt implant can generate a fresh certificate per campaign.
*/
