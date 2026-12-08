###-begin-forgejo-completions-###
#
# Static completion script for Fish
#
# Generated from the Forgejo command catalog; do not edit.
# Install completions/forgejo.fish for fish.
#

function __forgejo_completion_at
    set -l tokens (commandline -opc)
    set -e tokens[1]
    set -l selector
    set -l skip_value 0
    for token in $tokens
        if test $skip_value -eq 1
            set skip_value 0
            continue
        end
        switch "$token"
            case --input-output --approve
                set skip_value 1
            case '-*'
                continue
            case '*'
                set -a selector "$token"
                if test (count $selector) -eq 2
                    break
                end
                switch "$token"
                    case api
                        break
                end
        end
    end
    test (string join / -- forgejo $selector) = (string join / -- forgejo $argv)
end

complete -c forgejo -n '__forgejo_completion_at' -f
complete -c forgejo -n '__forgejo_completion_at' -f -a 'api' -d 'Call an advertised Forgejo API operation directly'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'smoke' -d 'Verify the request, approval, and output path'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'auth' -d 'Manage credentials for Forgejo hosts'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'repo' -d 'Create, inspect, and manage repositories'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'issue' -d 'Create, inspect, and manage issues'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'pr' -d 'Create, inspect, review, and merge pull requests'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'workflow' -d 'Inspect local workflow files and dispatch them on the Host'
complete -c forgejo -n '__forgejo_completion_at' -f -a 'run' -d 'Inspect and manage Actions runs'
complete -c forgejo -n '__forgejo_completion_at; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at api' -f
complete -c forgejo -n '__forgejo_completion_at api' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at api; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt method; or contains -- (commandline -poc)[-1] --method; end' -l method -d 'HTTP method' -r -f
complete -c forgejo -n '__forgejo_completion_at api' -l header -d 'HTTP header, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at api' -l raw-field -d 'Raw request field, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at api' -l field -d 'Request field, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt input; or contains -- (commandline -poc)[-1] --input; end' -l input -d 'Read request bytes from a file or standard input' -r -F
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt page; or contains -- (commandline -poc)[-1] --page; end' -l page -d 'Page number' -r -f
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt limit; or contains -- (commandline -poc)[-1] --limit; end' -l limit -d 'Maximum results per page' -r -f
complete -c forgejo -n '__forgejo_completion_at api; and not __fish_contains_opt all' -l all -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at api; and not __fish_contains_opt include' -l include -d 'Include response headers'
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt output; or contains -- (commandline -poc)[-1] --output; end' -l output -d 'Write output to a file' -r -F
complete -c forgejo -n '__forgejo_completion_at api; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at api; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at api; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt method' -f -a '--method' -d 'HTTP method'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct)' -f -a '--header' -d 'HTTP header, repeatable'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct)' -f -a '--raw-field' -d 'Raw request field, repeatable'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct)' -f -a '--field' -d 'Request field, repeatable'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input' -f -a '--input' -d 'Read request bytes from a file or standard input'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt page' -f -a '--page' -d 'Page number'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt limit' -f -a '--limit' -d 'Maximum results per page'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt all' -f -a '--all' -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt include' -f -a '--include' -d 'Include response headers'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt output' -f -a '--output' -d 'Write output to a file'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at api; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at smoke' -f
complete -c forgejo -n '__forgejo_completion_at smoke' -f -a 'echo' -d 'Echo a value back to verify the request and approval path'
complete -c forgejo -n '__forgejo_completion_at smoke; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at smoke; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at smoke; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at smoke' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at smoke; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at smoke; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at smoke; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at smoke; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at smoke; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at smoke; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at smoke echo' -f
complete -c forgejo -n '__forgejo_completion_at smoke echo' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and begin; not __fish_contains_opt value; or contains -- (commandline -poc)[-1] --value; end' -l value -d 'Value to echo' -r -f
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt value' -f -a '--value' -d 'Value to echo'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at smoke echo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at auth' -f
complete -c forgejo -n '__forgejo_completion_at auth' -f -a 'login' -d 'Store credentials for a Forgejo host'
complete -c forgejo -n '__forgejo_completion_at auth' -f -a 'status' -d 'Show stored credential and profile status for a host'
complete -c forgejo -n '__forgejo_completion_at auth' -f -a 'logout' -d 'Remove stored credentials for a host'
complete -c forgejo -n '__forgejo_completion_at auth; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at auth' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at auth; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth login' -f
complete -c forgejo -n '__forgejo_completion_at auth login' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth login; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth login; and begin; not __fish_contains_opt url; or contains -- (commandline -poc)[-1] --url; end' -l url -d 'Forgejo host URL' -r -f
complete -c forgejo -n '__forgejo_completion_at auth login; and not __fish_contains_opt token-stdin' -l token-stdin -d 'Read the token from standard input'
complete -c forgejo -n '__forgejo_completion_at auth login; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth login; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth login; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt url' -f -a '--url' -d 'Forgejo host URL'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt token-stdin' -f -a '--token-stdin' -d 'Read the token from standard input'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth login; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at auth status' -f
complete -c forgejo -n '__forgejo_completion_at auth status' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth status; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth status; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at auth status; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth status; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth status; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at auth status; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at auth status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at auth logout' -f
complete -c forgejo -n '__forgejo_completion_at auth logout' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth logout; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at auth logout; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth logout; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at auth logout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo' -f
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'list' -d 'List repositories for an owner or the authenticated account'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'view' -d 'Show a repository\'s metadata'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'clone' -d 'Clone a repository and configure its Git remote'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'create' -d 'Create a repository, optionally wiring it to a local source'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'edit' -d 'Change a repository\'s description, website, default branch, or visibility'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'rename' -d 'Rename a repository'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'archive' -d 'Archive a repository, making it read-only'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'unarchive' -d 'Restore an archived repository to writable'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'delete' -d 'Permanently delete a repository'
complete -c forgejo -n '__forgejo_completion_at repo' -f -a 'fork' -d 'Fork a repository under an account or organization'
complete -c forgejo -n '__forgejo_completion_at repo; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo list' -f
complete -c forgejo -n '__forgejo_completion_at repo list' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo list; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt owner; or contains -- (commandline -poc)[-1] --owner; end' -l owner -d 'Repository owner' -r -f
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt page; or contains -- (commandline -poc)[-1] --page; end' -l page -d 'Page number' -r -f
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt limit; or contains -- (commandline -poc)[-1] --limit; end' -l limit -d 'Maximum results per page' -r -f
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt visibility; or contains -- (commandline -poc)[-1] --visibility; end' -l visibility -d 'Repository visibility' -r -f
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt archived; or contains -- (commandline -poc)[-1] --archived; end' -l archived -d 'Include archived repositories' -r -f
complete -c forgejo -n '__forgejo_completion_at repo list; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo list; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo list; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt owner' -f -a '--owner' -d 'Repository owner'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt page' -f -a '--page' -d 'Page number'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt limit' -f -a '--limit' -d 'Maximum results per page'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt visibility' -f -a '--visibility' -d 'Repository visibility'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt archived' -f -a '--archived' -d 'Include archived repositories'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo view' -f
complete -c forgejo -n '__forgejo_completion_at repo view' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo view; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo view; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo view; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo view; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo view; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo view; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo clone' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo clone; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo clone; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo clone; and begin; not __fish_contains_opt remote; or contains -- (commandline -poc)[-1] --remote; end' -l remote -d 'Git remote name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo clone; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo clone; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt remote' -f -a '--remote' -d 'Git remote name'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo clone; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo clone' -r -F
complete -c forgejo -n '__forgejo_completion_at repo create' -f
complete -c forgejo -n '__forgejo_completion_at repo create' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo create; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt owner; or contains -- (commandline -poc)[-1] --owner; end' -l owner -d 'Repository owner' -r -f
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt description; or contains -- (commandline -poc)[-1] --description; end' -l description -d 'Repository description' -r -f
complete -c forgejo -n '__forgejo_completion_at repo create; and not __fish_contains_opt private' -l private -d 'Make the repository private'
complete -c forgejo -n '__forgejo_completion_at repo create; and not __fish_contains_opt init' -l init -d 'Initialize the repository'
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt default-branch; or contains -- (commandline -poc)[-1] --default-branch; end' -l default-branch -d 'Default branch name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt source; or contains -- (commandline -poc)[-1] --source; end' -l source -d 'Source repository' -r -f
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt remote; or contains -- (commandline -poc)[-1] --remote; end' -l remote -d 'Git remote name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo create; and not __fish_contains_opt push' -l push -d 'Push the current branch after creation'
complete -c forgejo -n '__forgejo_completion_at repo create; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo create; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo create; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt owner' -f -a '--owner' -d 'Repository owner'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt description' -f -a '--description' -d 'Repository description'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt private' -f -a '--private' -d 'Make the repository private'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt init' -f -a '--init' -d 'Initialize the repository'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt default-branch' -f -a '--default-branch' -d 'Default branch name'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt source' -f -a '--source' -d 'Source repository'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt remote' -f -a '--remote' -d 'Git remote name'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt push' -f -a '--push' -d 'Push the current branch after creation'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo edit' -f
complete -c forgejo -n '__forgejo_completion_at repo edit' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt description; or contains -- (commandline -poc)[-1] --description; end' -l description -d 'Repository description' -r -f
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt website; or contains -- (commandline -poc)[-1] --website; end' -l website -d 'Repository website URL' -r -f
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt default-branch; or contains -- (commandline -poc)[-1] --default-branch; end' -l default-branch -d 'Default branch name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt visibility; or contains -- (commandline -poc)[-1] --visibility; end' -l visibility -d 'Repository visibility' -r -f
complete -c forgejo -n '__forgejo_completion_at repo edit; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo edit; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt description' -f -a '--description' -d 'Repository description'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt website' -f -a '--website' -d 'Repository website URL'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt default-branch' -f -a '--default-branch' -d 'Default branch name'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt visibility' -f -a '--visibility' -d 'Repository visibility'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo rename' -f
complete -c forgejo -n '__forgejo_completion_at repo rename' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo rename; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo rename; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo rename; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo rename; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo rename; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo archive' -f
complete -c forgejo -n '__forgejo_completion_at repo archive' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo archive; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo archive; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo archive; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo archive; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo archive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo unarchive' -f
complete -c forgejo -n '__forgejo_completion_at repo unarchive' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo unarchive; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo delete' -f
complete -c forgejo -n '__forgejo_completion_at repo delete' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo delete; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo delete; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo delete; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo delete; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at repo fork' -f
complete -c forgejo -n '__forgejo_completion_at repo fork' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo fork; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo fork; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at repo fork; and begin; not __fish_contains_opt owner; or contains -- (commandline -poc)[-1] --owner; end' -l owner -d 'Repository owner' -r -f
complete -c forgejo -n '__forgejo_completion_at repo fork; and begin; not __fish_contains_opt name; or contains -- (commandline -poc)[-1] --name; end' -l name -d 'Repository name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo fork; and not __fish_contains_opt clone' -l clone -d 'Clone the fork locally'
complete -c forgejo -n '__forgejo_completion_at repo fork; and begin; not __fish_contains_opt remote; or contains -- (commandline -poc)[-1] --remote; end' -l remote -d 'Git remote name' -r -f
complete -c forgejo -n '__forgejo_completion_at repo fork; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo fork; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt owner' -f -a '--owner' -d 'Repository owner'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt name' -f -a '--name' -d 'Repository name'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt clone' -f -a '--clone' -d 'Clone the fork locally'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt remote' -f -a '--remote' -d 'Git remote name'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at repo fork; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue' -f
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'list' -d 'List issues in a repository'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'view' -d 'Show one issue, optionally with its comments'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'create' -d 'Open an issue, with optional labels and assignees'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'edit' -d 'Change an issue\'s title, body, labels, assignees, or due date'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'close' -d 'Close an issue'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'reopen' -d 'Reopen a closed issue'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'comment' -d 'Add a comment to an issue'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'delete' -d 'Permanently delete an issue'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'pin' -d 'Pin an issue to the top of the list'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'unpin' -d 'Remove an issue\'s pin'
complete -c forgejo -n '__forgejo_completion_at issue' -f -a 'status' -d 'Summarize open issues in a repository'
complete -c forgejo -n '__forgejo_completion_at issue; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue list' -f
complete -c forgejo -n '__forgejo_completion_at issue list' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue list; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt state; or contains -- (commandline -poc)[-1] --state; end' -l state -d 'Issue or pull request state' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list' -l label -d 'Label, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list' -l assignee -d 'Assignee, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt author; or contains -- (commandline -poc)[-1] --author; end' -l author -d 'Author login' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt mention; or contains -- (commandline -poc)[-1] --mention; end' -l mention -d 'Mentioned login' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt milestone; or contains -- (commandline -poc)[-1] --milestone; end' -l milestone -d 'Milestone name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt search; or contains -- (commandline -poc)[-1] --search; end' -l search -d 'Search query' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt type; or contains -- (commandline -poc)[-1] --type; end' -l type -d 'Issue type' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt sort; or contains -- (commandline -poc)[-1] --sort; end' -l sort -d 'Sort field' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt page; or contains -- (commandline -poc)[-1] --page; end' -l page -d 'Page number' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt limit; or contains -- (commandline -poc)[-1] --limit; end' -l limit -d 'Maximum results per page' -r -f
complete -c forgejo -n '__forgejo_completion_at issue list; and not __fish_contains_opt all' -l all -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at issue list; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue list; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue list; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt state' -f -a '--state' -d 'Issue or pull request state'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct)' -f -a '--label' -d 'Label, repeatable'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct)' -f -a '--assignee' -d 'Assignee, repeatable'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt author' -f -a '--author' -d 'Author login'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt mention' -f -a '--mention' -d 'Mentioned login'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt milestone' -f -a '--milestone' -d 'Milestone name'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt search' -f -a '--search' -d 'Search query'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt type' -f -a '--type' -d 'Issue type'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt sort' -f -a '--sort' -d 'Sort field'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt page' -f -a '--page' -d 'Page number'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt limit' -f -a '--limit' -d 'Maximum results per page'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt all' -f -a '--all' -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue view' -f
complete -c forgejo -n '__forgejo_completion_at issue view' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue view; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue view; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue view; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue view; and not __fish_contains_opt comments' -l comments -d 'Include comments'
complete -c forgejo -n '__forgejo_completion_at issue view; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue view; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue view; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt comments' -f -a '--comments' -d 'Include comments'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue create' -f
complete -c forgejo -n '__forgejo_completion_at issue create' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue create; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt title; or contains -- (commandline -poc)[-1] --title; end' -l title -d 'Title' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at issue create' -l assignee -d 'Assignee, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create' -l label -d 'Label, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt milestone; or contains -- (commandline -poc)[-1] --milestone; end' -l milestone -d 'Milestone name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt due-date; or contains -- (commandline -poc)[-1] --due-date; end' -l due-date -d 'Due date' -r -f
complete -c forgejo -n '__forgejo_completion_at issue create; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue create; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue create; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt title' -f -a '--title' -d 'Title'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct)' -f -a '--assignee' -d 'Assignee, repeatable'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct)' -f -a '--label' -d 'Label, repeatable'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt milestone' -f -a '--milestone' -d 'Milestone name'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt due-date' -f -a '--due-date' -d 'Due date'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue edit' -f
complete -c forgejo -n '__forgejo_completion_at issue edit' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt title; or contains -- (commandline -poc)[-1] --title; end' -l title -d 'Title' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at issue edit' -l assignee -d 'Assignee, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit' -l label -d 'Label, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and not __fish_contains_opt clear-labels' -l clear-labels -d 'Remove every label'
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt milestone; or contains -- (commandline -poc)[-1] --milestone; end' -l milestone -d 'Milestone name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt due-date; or contains -- (commandline -poc)[-1] --due-date; end' -l due-date -d 'Due date' -r -f
complete -c forgejo -n '__forgejo_completion_at issue edit; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue edit; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt title' -f -a '--title' -d 'Title'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--assignee' -d 'Assignee, repeatable'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--label' -d 'Label, repeatable'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt clear-labels' -f -a '--clear-labels' -d 'Remove every label'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt milestone' -f -a '--milestone' -d 'Milestone name'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt due-date' -f -a '--due-date' -d 'Due date'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue close' -f
complete -c forgejo -n '__forgejo_completion_at issue close' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue close; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue close; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue close; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue close; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue close; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue close; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue close; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue reopen' -f
complete -c forgejo -n '__forgejo_completion_at issue reopen' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue reopen; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue reopen; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue comment' -f
complete -c forgejo -n '__forgejo_completion_at issue comment' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue comment; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue comment; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue comment; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at issue comment; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at issue comment; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue comment; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue delete' -f
complete -c forgejo -n '__forgejo_completion_at issue delete' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue delete; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue delete; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue delete; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue delete; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue pin' -f
complete -c forgejo -n '__forgejo_completion_at issue pin' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue pin; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue pin; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue pin; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue pin; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue pin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue unpin' -f
complete -c forgejo -n '__forgejo_completion_at issue unpin' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue unpin; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue unpin; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at issue status' -f
complete -c forgejo -n '__forgejo_completion_at issue status' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue status; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue status; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at issue status; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at issue status; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue status; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue status; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at issue status; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr' -f
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'list' -d 'List pull requests in a repository'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'view' -d 'Show one pull request, optionally with its comments'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'create' -d 'Open a pull request from a head branch onto a base'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'edit' -d 'Change a pull request\'s title, body, base, labels, or assignees'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'comment' -d 'Add a comment to a pull request'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'diff' -d 'Fetch a pull request\'s diff or patch'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'checkout' -d 'Check out a pull request\'s head branch locally'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'checks' -d 'Report check runs for a pull request'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'review' -d 'Submit a review approving, commenting, or requesting changes'
complete -c forgejo -n '__forgejo_completion_at pr' -f -a 'merge' -d 'Merge a pull request using exactly one merge method'
complete -c forgejo -n '__forgejo_completion_at pr; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr list' -f
complete -c forgejo -n '__forgejo_completion_at pr list' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr list; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt state; or contains -- (commandline -poc)[-1] --state; end' -l state -d 'Issue or pull request state' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt base; or contains -- (commandline -poc)[-1] --base; end' -l base -d 'Base branch' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt head; or contains -- (commandline -poc)[-1] --head; end' -l head -d 'Head branch' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt author; or contains -- (commandline -poc)[-1] --author; end' -l author -d 'Author login' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list' -l label -d 'Label, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt milestone; or contains -- (commandline -poc)[-1] --milestone; end' -l milestone -d 'Milestone name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt sort; or contains -- (commandline -poc)[-1] --sort; end' -l sort -d 'Sort field' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt page; or contains -- (commandline -poc)[-1] --page; end' -l page -d 'Page number' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt limit; or contains -- (commandline -poc)[-1] --limit; end' -l limit -d 'Maximum results per page' -r -f
complete -c forgejo -n '__forgejo_completion_at pr list; and not __fish_contains_opt all' -l all -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at pr list; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr list; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr list; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt state' -f -a '--state' -d 'Issue or pull request state'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt base' -f -a '--base' -d 'Base branch'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt head' -f -a '--head' -d 'Head branch'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt author' -f -a '--author' -d 'Author login'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct)' -f -a '--label' -d 'Label, repeatable'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt milestone' -f -a '--milestone' -d 'Milestone name'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt sort' -f -a '--sort' -d 'Sort field'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt page' -f -a '--page' -d 'Page number'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt limit' -f -a '--limit' -d 'Maximum results per page'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt all' -f -a '--all' -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr view' -f
complete -c forgejo -n '__forgejo_completion_at pr view' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr view; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr view; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr view; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr view; and not __fish_contains_opt comments' -l comments -d 'Include comments'
complete -c forgejo -n '__forgejo_completion_at pr view; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr view; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr view; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt comments' -f -a '--comments' -d 'Include comments'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr create' -f
complete -c forgejo -n '__forgejo_completion_at pr create' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr create; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt title; or contains -- (commandline -poc)[-1] --title; end' -l title -d 'Title' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt base; or contains -- (commandline -poc)[-1] --base; end' -l base -d 'Base branch' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt head; or contains -- (commandline -poc)[-1] --head; end' -l head -d 'Head branch' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create' -l assignee -d 'Assignee, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create' -l label -d 'Label, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt milestone; or contains -- (commandline -poc)[-1] --milestone; end' -l milestone -d 'Milestone name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create' -l reviewer -d 'Reviewer, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at pr create; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr create; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr create; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt title' -f -a '--title' -d 'Title'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt base' -f -a '--base' -d 'Base branch'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt head' -f -a '--head' -d 'Head branch'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct)' -f -a '--assignee' -d 'Assignee, repeatable'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct)' -f -a '--label' -d 'Label, repeatable'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt milestone' -f -a '--milestone' -d 'Milestone name'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct)' -f -a '--reviewer' -d 'Reviewer, repeatable'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr create; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr edit' -f
complete -c forgejo -n '__forgejo_completion_at pr edit' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt title; or contains -- (commandline -poc)[-1] --title; end' -l title -d 'Title' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt base; or contains -- (commandline -poc)[-1] --base; end' -l base -d 'Base branch' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit' -l assignee -d 'Assignee, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit' -l label -d 'Label, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit; and not __fish_contains_opt clear-labels' -l clear-labels -d 'Remove every label'
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt milestone; or contains -- (commandline -poc)[-1] --milestone; end' -l milestone -d 'Milestone name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr edit; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr edit; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt title' -f -a '--title' -d 'Title'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt base' -f -a '--base' -d 'Base branch'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--assignee' -d 'Assignee, repeatable'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct)' -f -a '--label' -d 'Label, repeatable'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt clear-labels' -f -a '--clear-labels' -d 'Remove every label'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt milestone' -f -a '--milestone' -d 'Milestone name'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr edit; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr comment' -f
complete -c forgejo -n '__forgejo_completion_at pr comment' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr comment; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr comment; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr comment; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at pr comment; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at pr comment; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr comment; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr comment; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr diff' -f
complete -c forgejo -n '__forgejo_completion_at pr diff' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr diff; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr diff; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr diff; and not __fish_contains_opt patch' -l patch -d 'Request patch output'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not __fish_contains_opt binary' -l binary -d 'Include binary changes'
complete -c forgejo -n '__forgejo_completion_at pr diff; and begin; not __fish_contains_opt output; or contains -- (commandline -poc)[-1] --output; end' -l output -d 'Write output to a file' -r -F
complete -c forgejo -n '__forgejo_completion_at pr diff; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr diff; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt patch' -f -a '--patch' -d 'Request patch output'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt binary' -f -a '--binary' -d 'Include binary changes'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt output' -f -a '--output' -d 'Write output to a file'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr diff; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr checkout' -f
complete -c forgejo -n '__forgejo_completion_at pr checkout' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checkout; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checkout; and begin; not __fish_contains_opt branch; or contains -- (commandline -poc)[-1] --branch; end' -l branch -d 'Local branch name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not __fish_contains_opt force' -l force -d 'Force the operation'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and begin; not __fish_contains_opt remote; or contains -- (commandline -poc)[-1] --remote; end' -l remote -d 'Git remote name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt branch' -f -a '--branch' -d 'Local branch name'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt force' -f -a '--force' -d 'Force the operation'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt remote' -f -a '--remote' -d 'Git remote name'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr checkout; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr checks' -f
complete -c forgejo -n '__forgejo_completion_at pr checks' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr checks; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checks; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checks; and not __fish_contains_opt watch' -l watch -d 'Wait for completion'
complete -c forgejo -n '__forgejo_completion_at pr checks; and begin; not __fish_contains_opt interval; or contains -- (commandline -poc)[-1] --interval; end' -l interval -d 'Polling interval, such as 5s or 1m' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checks; and begin; not __fish_contains_opt timeout; or contains -- (commandline -poc)[-1] --timeout; end' -l timeout -d 'Polling timeout, such as 5m or 1h' -r -f
complete -c forgejo -n '__forgejo_completion_at pr checks; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr checks; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt watch' -f -a '--watch' -d 'Wait for completion'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt interval' -f -a '--interval' -d 'Polling interval, such as 5s or 1m'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt timeout' -f -a '--timeout' -d 'Polling timeout, such as 5m or 1h'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr checks; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr review' -f
complete -c forgejo -n '__forgejo_completion_at pr review' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr review; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr review; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr review; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr review; and not __fish_contains_opt request-changes' -l request-changes -d 'Request changes'
complete -c forgejo -n '__forgejo_completion_at pr review; and not __fish_contains_opt comment' -l comment -d 'Leave a comment review'
complete -c forgejo -n '__forgejo_completion_at pr review; and begin; not __fish_contains_opt body; or contains -- (commandline -poc)[-1] --body; end' -l body -d 'Body text' -r -f
complete -c forgejo -n '__forgejo_completion_at pr review; and begin; not __fish_contains_opt body-file; or contains -- (commandline -poc)[-1] --body-file; end' -l body-file -d 'Read body text from a file' -r -F
complete -c forgejo -n '__forgejo_completion_at pr review; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr review; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr review; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt request-changes' -f -a '--request-changes' -d 'Request changes'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt comment' -f -a '--comment' -d 'Leave a comment review'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body' -f -a '--body' -d 'Body text'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt body-file' -f -a '--body-file' -d 'Read body text from a file'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr review; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at pr merge' -f
complete -c forgejo -n '__forgejo_completion_at pr merge' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr merge; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at pr merge; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt merge' -l merge -d 'Merge with a merge commit'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt rebase' -l rebase -d 'Merge by rebasing'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt rebase-merge' -l rebase-merge -d 'Rebase then merge'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt squash' -l squash -d 'Squash commits when merging'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt fast-forward-only' -l fast-forward-only -d 'Allow only fast-forward merges'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt delete-branch' -l delete-branch -d 'Delete the branch after merging'
complete -c forgejo -n '__forgejo_completion_at pr merge; and begin; not __fish_contains_opt match-head; or contains -- (commandline -poc)[-1] --match-head; end' -l match-head -d 'Match pull requests by head branch' -r -f
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt when-checks-succeed' -l when-checks-succeed -d 'Wait for required checks'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr merge; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt merge' -f -a '--merge' -d 'Merge with a merge commit'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt rebase' -f -a '--rebase' -d 'Merge by rebasing'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt rebase-merge' -f -a '--rebase-merge' -d 'Rebase then merge'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt squash' -f -a '--squash' -d 'Squash commits when merging'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt fast-forward-only' -f -a '--fast-forward-only' -d 'Allow only fast-forward merges'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt delete-branch' -f -a '--delete-branch' -d 'Delete the branch after merging'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt match-head' -f -a '--match-head' -d 'Match pull requests by head branch'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt when-checks-succeed' -f -a '--when-checks-succeed' -d 'Wait for required checks'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at pr merge; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at workflow' -f
complete -c forgejo -n '__forgejo_completion_at workflow' -f -a 'list' -d 'List workflow files in the local working directory'
complete -c forgejo -n '__forgejo_completion_at workflow' -f -a 'view' -d 'Show a workflow file from the local working directory'
complete -c forgejo -n '__forgejo_completion_at workflow' -f -a 'run' -d 'Dispatch a workflow on the Host'
complete -c forgejo -n '__forgejo_completion_at workflow; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at workflow' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at workflow; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow list' -f
complete -c forgejo -n '__forgejo_completion_at workflow list' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow list; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at workflow view' -f
complete -c forgejo -n '__forgejo_completion_at workflow view' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow view; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at workflow run' -f
complete -c forgejo -n '__forgejo_completion_at workflow run' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow run; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at workflow run; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at workflow run; and begin; not __fish_contains_opt ref; or contains -- (commandline -poc)[-1] --ref; end' -l ref -d 'Git ref; run list reads a short name as refs/heads/<branch>' -r -f
complete -c forgejo -n '__forgejo_completion_at workflow run' -l field -d 'Workflow input field, sent verbatim, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at workflow run; and not __fish_contains_opt watch' -l watch -d 'Wait for completion'
complete -c forgejo -n '__forgejo_completion_at workflow run; and begin; not __fish_contains_opt interval; or contains -- (commandline -poc)[-1] --interval; end' -l interval -d 'Polling interval, such as 5s or 1m' -r -f
complete -c forgejo -n '__forgejo_completion_at workflow run; and begin; not __fish_contains_opt timeout; or contains -- (commandline -poc)[-1] --timeout; end' -l timeout -d 'Polling timeout, such as 5m or 1h' -r -f
complete -c forgejo -n '__forgejo_completion_at workflow run; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow run; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt ref' -f -a '--ref' -d 'Git ref; run list reads a short name as refs/heads/<branch>'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct)' -f -a '--field' -d 'Workflow input field, sent verbatim, repeatable'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt watch' -f -a '--watch' -d 'Wait for completion'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt interval' -f -a '--interval' -d 'Polling interval, such as 5s or 1m'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt timeout' -f -a '--timeout' -d 'Polling timeout, such as 5m or 1h'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at workflow run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run' -f
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'list' -d 'List Actions runs in a repository'
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'view' -d 'Show one Actions run, optionally with job logs'
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'cancel' -d 'Cancel an in-progress Actions run'
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'delete' -d 'Delete an Actions run and its logs'
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'download' -d 'Download an Actions run\'s artifacts'
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'watch' -d 'Poll an Actions run until it settles'
complete -c forgejo -n '__forgejo_completion_at run' -f -a 'rerun' -d 'Rerun an Actions run, which needs a Host extension'
complete -c forgejo -n '__forgejo_completion_at run; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run list' -f
complete -c forgejo -n '__forgejo_completion_at run list' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run list; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt workflow; or contains -- (commandline -poc)[-1] --workflow; end' -l workflow -d 'Workflow name or ID' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt event; or contains -- (commandline -poc)[-1] --event; end' -l event -d 'Workflow event' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt status; or contains -- (commandline -poc)[-1] --status; end' -l status -d 'Run status' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt ref; or contains -- (commandline -poc)[-1] --ref; end' -l ref -d 'Git ref; run list reads a short name as refs/heads/<branch>' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt commit; or contains -- (commandline -poc)[-1] --commit; end' -l commit -d 'Commit SHA' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt run-number; or contains -- (commandline -poc)[-1] --run-number; end' -l run-number -d 'Run number' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt page; or contains -- (commandline -poc)[-1] --page; end' -l page -d 'Page number' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt limit; or contains -- (commandline -poc)[-1] --limit; end' -l limit -d 'Maximum results per page' -r -f
complete -c forgejo -n '__forgejo_completion_at run list; and not __fish_contains_opt all' -l all -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at run list; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run list; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run list; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt workflow' -f -a '--workflow' -d 'Workflow name or ID'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt event' -f -a '--event' -d 'Workflow event'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt status' -f -a '--status' -d 'Run status'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt ref' -f -a '--ref' -d 'Git ref; run list reads a short name as refs/heads/<branch>'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt commit' -f -a '--commit' -d 'Commit SHA'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt run-number' -f -a '--run-number' -d 'Run number'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt page' -f -a '--page' -d 'Page number'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt limit' -f -a '--limit' -d 'Maximum results per page'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt all' -f -a '--all' -d 'Include all results'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run list; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run view' -f
complete -c forgejo -n '__forgejo_completion_at run view' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run view; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run view; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run view; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run view; and begin; not __fish_contains_opt job; or contains -- (commandline -poc)[-1] --job; end' -l job -d 'Job name' -r -f
complete -c forgejo -n '__forgejo_completion_at run view; and begin; not __fish_contains_opt job-id; or contains -- (commandline -poc)[-1] --job-id; end' -l job-id -d 'Job ID' -r -f
complete -c forgejo -n '__forgejo_completion_at run view; and not __fish_contains_opt log' -l log -d 'Include job logs'
complete -c forgejo -n '__forgejo_completion_at run view; and not __fish_contains_opt log-failed' -l log-failed -d 'Include failed job logs'
complete -c forgejo -n '__forgejo_completion_at run view; and begin; not __fish_contains_opt output; or contains -- (commandline -poc)[-1] --output; end' -l output -d 'Write output to a file' -r -F
complete -c forgejo -n '__forgejo_completion_at run view; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run view; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run view; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt job' -f -a '--job' -d 'Job name'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt job-id' -f -a '--job-id' -d 'Job ID'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt log' -f -a '--log' -d 'Include job logs'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt log-failed' -f -a '--log-failed' -d 'Include failed job logs'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt output' -f -a '--output' -d 'Write output to a file'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run view; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run cancel' -f
complete -c forgejo -n '__forgejo_completion_at run cancel' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run cancel; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run cancel; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run cancel; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run cancel; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run cancel; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run delete' -f
complete -c forgejo -n '__forgejo_completion_at run delete' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run delete; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run delete; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run delete; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run delete; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run delete; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run delete; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run delete; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run download' -f
complete -c forgejo -n '__forgejo_completion_at run download' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run download; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run download; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run download; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run download' -l artifact -d 'Artifact name, repeatable' -r -f
complete -c forgejo -n '__forgejo_completion_at run download; and begin; not __fish_contains_opt dir; or contains -- (commandline -poc)[-1] --dir; end' -l dir -d 'Download directory' -r -F
complete -c forgejo -n '__forgejo_completion_at run download; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run download; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run download; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct)' -f -a '--artifact' -d 'Artifact name, repeatable'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dir' -f -a '--dir' -d 'Download directory'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run download; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run watch' -f
complete -c forgejo -n '__forgejo_completion_at run watch' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run watch; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run watch; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run watch; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run watch; and begin; not __fish_contains_opt interval; or contains -- (commandline -poc)[-1] --interval; end' -l interval -d 'Polling interval, such as 5s or 1m' -r -f
complete -c forgejo -n '__forgejo_completion_at run watch; and begin; not __fish_contains_opt timeout; or contains -- (commandline -poc)[-1] --timeout; end' -l timeout -d 'Polling timeout, such as 5m or 1h' -r -f
complete -c forgejo -n '__forgejo_completion_at run watch; and not __fish_contains_opt exit-status' -l exit-status -d 'Exit nonzero when the run fails'
complete -c forgejo -n '__forgejo_completion_at run watch; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run watch; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run watch; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt interval' -f -a '--interval' -d 'Polling interval, such as 5s or 1m'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt timeout' -f -a '--timeout' -d 'Polling timeout, such as 5m or 1h'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt exit-status' -f -a '--exit-status' -d 'Exit nonzero when the run fails'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run watch; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'
complete -c forgejo -n '__forgejo_completion_at run rerun' -f
complete -c forgejo -n '__forgejo_completion_at run rerun' -l approve -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not __fish_contains_opt dry-run' -l dry-run -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run rerun; and begin; not __fish_contains_opt host; or contains -- (commandline -poc)[-1] --host; end' -l host -d 'Forgejo host URL or configured host name' -r -f
complete -c forgejo -n '__forgejo_completion_at run rerun; and begin; not __fish_contains_opt repo; or contains -- (commandline -poc)[-1] --repo; end' -l repo -d 'Repository selector' -r -f
complete -c forgejo -n '__forgejo_completion_at run rerun; and begin; not __fish_contains_opt job; or contains -- (commandline -poc)[-1] --job; end' -l job -d 'Job name' -r -f
complete -c forgejo -n '__forgejo_completion_at run rerun; and begin; not __fish_contains_opt job-id; or contains -- (commandline -poc)[-1] --job-id; end' -l job-id -d 'Job ID' -r -f
complete -c forgejo -n '__forgejo_completion_at run rerun; and not __fish_contains_opt -s V version' -l version -s V -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not __fish_contains_opt agent' -l agent -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run rerun; and begin; not __fish_contains_opt input-output; or contains -- (commandline -poc)[-1] --input-output; end' -l input-output -d 'Use strict Request mode' -r -f -a 'json'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct)' -f -a '--approve' -d 'Approve a planned mutation with its one-time grant'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt dry-run' -f -a '--dry-run' -d 'Show planned effects without executing them'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt host' -f -a '--host' -d 'Forgejo host URL or configured host name'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt repo' -f -a '--repo' -d 'Repository selector'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt job' -f -a '--job' -d 'Job name'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt job-id' -f -a '--job-id' -d 'Job ID'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt -s V version' -f -a '--version' -d 'Print CLI version'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt agent' -f -a '--agent' -d 'Emit a typed outcome without prompting or inference'
complete -c forgejo -n '__forgejo_completion_at run rerun; and not string match -q -- "-*" (commandline -ct); and not __fish_contains_opt input-output' -f -a '--input-output' -d 'Use strict Request mode'

###-end-forgejo-completions-###
