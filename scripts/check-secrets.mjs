import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .toString().split('\0').filter(Boolean);
const secretPath = /(?:^|\/)(?:\.env(?:\.(?!example$)[^/]+)?|secrets\.json|appsettings\.Local\.json|id_(?:rsa|ed25519))(?:$)|\.(?:key|pfx|p12)$/i;
const credential = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{12,}|(?:ghp_|github_pat_)[A-Za-z0-9_]{20,}|postgres(?:ql)?:\/\/[^\s"'<>:@]+:[^\s"'<>@]+@/;
const flagged = paths.filter(path => {
    if (secretPath.test(path)) return true;
    if (!existsSync(path)) return false;
    const bytes = readFileSync(path);
    if (bytes.includes(0)) return false;
    // Only the exact Compose interpolation is a placeholder. Still inspect the rest of the file.
    const text = path === 'docker/compose.yaml'
        ? bytes.toString().replaceAll(':${DEV_DB_PASSWORD}@', '@')
        : bytes.toString();
    return credential.test(text);
});
if (flagged.length) {
    console.error('Review potential secret in file(s):\n' + flagged.join('\n'));
    process.exit(1);
}
console.log(`Basic credential scan checked ${paths.length} paths.`);
