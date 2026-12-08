###-begin-forgejo-completions-###
#
# Static completion script for Bash
#
# Generated from the Forgejo command catalog; do not edit.
# Install completions/forgejo.bash for bash.
#

if ! type _init_completion &>/dev/null; then
  _init_completion()
  {
    COMPREPLY=()
    local _i _j=0 _piece _line="$COMP_LINE"
    words=("${COMP_WORDS[0]}")
    cword=0
    _line="${_line#*"${COMP_WORDS[0]}"}"
    for ((_i = 1; _i < ${#COMP_WORDS[@]}; _i++)); do
      _piece="${COMP_WORDS[_i]}"
      if [[ "$_line" == [[:blank:]]* ]]; then
        ((_j++))
        words[_j]="$_piece"
      else
        words[_j]="${words[_j]}$_piece"
      fi
      ((_i == COMP_CWORD)) && cword=$_j
      _line="${_line#*"$_piece"}"
    done
    cur="${words[cword]}"
    prev=""
    ((cword > 0)) && prev="${words[cword-1]}"
    return 0
  }
fi

_forgejo--choices()
{
  local _cur="$1" _word="$2"; shift 2

  local _head="${_cur%"$_word"}"
  local _open=""
  case "$_head" in
    *\') _open="'" ;;
    *\") _open='"' ;;
  esac

  local _prefix="$_cur" _committed="$_head"
  _prefix=${_prefix//\\/}; _prefix=${_prefix//\"/}; _prefix=${_prefix//\'/}
  _committed=${_committed//\\/}; _committed=${_committed//\"/}; _committed=${_committed//\'/}

  COMPREPLY=()
  local _choice _rest _match
  for _choice in "$@"; do
    [[ "$_choice" == "$_prefix"* ]] || continue
    _rest="${_choice#"$_committed"}"
    case "$_open" in
      "'")
        if [[ "$_head" == "'" ]]; then
          _match=${_rest//\'/\'\\\'\'}
        else
          [[ "$_rest" == *\'* ]] && continue
          _match="$_rest"
        fi
        ;;
      '"')
        _match="${_rest//\\/\\\\}"
        _match="${_match//\$/\\$}"
        _match="${_match//\`/\\\`}"
        _match="${_match//\"/\\\"}"
        ;;
      *)
        printf -v _match '%q' "$_rest"
        [[ -z "$_head" && "$_match" == '~'* ]] && _match="\\$_match"
        ;;
    esac
    [[ -n "$_open" && "$_match" == *"$_open" ]] && _match+="$_open"
    COMPREPLY+=("$_match")
  done
}

_forgejo--paths()
{
  local _kind="$1" _cur="$2" _word="$3"

  local _prefix="$_cur" _committed="${_cur%"$_word"}"
  _prefix=${_prefix//\\/}; _prefix=${_prefix//\"/}; _prefix=${_prefix//\'/}
  _committed=${_committed//\\/}; _committed=${_committed//\"/}; _committed=${_committed//\'/}

  local _typed="" _dir="$_committed" _open="" _i
  if [[ "$_word" == */* ]]; then
    _typed="${_word%/*}/"
    _dir="${_prefix%/*}/"
    if [[ "$_cur" == "$_word" ]]; then
      for ((_i = 0; _i < ${#_typed}; _i++)); do
        case "$_open${_typed:_i:1}" in
          \\|\"\\) ((_i += 1)) ;;
          \"|\') _open="${_typed:_i:1}" ;;
          \"\"|\'\') _open="" ;;
        esac
      done
    fi
  fi

  local _path _names=() _rest="${_word#"$_typed"}"
  while IFS= read -r _path; do
    if [[ "$_path" == "$_dir"* ]]; then
      _names+=("$_committed${_path#"$_dir"}")
    elif [[ -z "$_committed" ]]; then
      _names+=("$_path")
      _typed="" _rest="" _open=""
    fi
  done < <(compgen "$_kind" -- "$_prefix")
  if [[ -n "$_open" ]]; then
    _typed+="$_open"
    _rest="${_prefix##*/}"
  fi

  _forgejo--choices "${_cur%"$_word"}$_rest" "$_rest" "${_names[@]}"
  for ((_i = 0; _i < ${#COMPREPLY[@]}; _i++)); do
    COMPREPLY[_i]="$_typed${COMPREPLY[_i]}"
  done
}

_forgejo_effect()
{
  local cur prev words cword i
  local _command_index=0
  _init_completion -n "$COMP_WORDBREAKS" || return
  local _comp_word="$2"

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      api)
        _forgejo_api "$i"
        return
        ;;
      smoke)
        _forgejo_smoke "$i"
        return
        ;;
      auth)
        _forgejo_auth "$i"
        return
        ;;
      repo)
        _forgejo_repo "$i"
        return
        ;;
      issue)
        _forgejo_issue "$i"
        return
        ;;
      pr)
        _forgejo_pr "$i"
        return
        ;;
      workflow)
        _forgejo_workflow "$i"
        return
        ;;
      run)
        _forgejo_run "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'api' 'smoke' 'auth' 'repo' 'issue' 'pr' 'workflow' 'run'
}

_forgejo_api()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --output)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14="" _used_15=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --method) _used_3=1 ;;
      --header) _used_4=1 ;;
      --raw-field) _used_5=1 ;;
      --field) _used_6=1 ;;
      --input) _used_7=1 ;;
      --page) _used_8=1 ;;
      --limit) _used_9=1 ;;
      --all) _used_10=1 ;;
      --include) _used_11=1 ;;
      --output) _used_12=1 ;;
      --version|-V) _used_13=1 ;;
      --agent) _used_14=1 ;;
      --input-output) _used_15=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --method"
  _filtered_flags+=" --header"
  _filtered_flags+=" --raw-field"
  _filtered_flags+=" --field"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --input"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --page"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --limit"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --all"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --include"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --output"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_15" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_smoke()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      echo)
        _forgejo_smoke_echo "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'echo'
}

_forgejo_smoke_echo()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --value) _used_2=1 ;;
      --version|-V) _used_3=1 ;;
      --agent) _used_4=1 ;;
      --input-output) _used_5=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --value"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_auth()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      login)
        _forgejo_auth_login "$i"
        return
        ;;
      status)
        _forgejo_auth_status "$i"
        return
        ;;
      logout)
        _forgejo_auth_logout "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'login' 'status' 'logout'
}

_forgejo_auth_login()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --url) _used_2=1 ;;
      --token-stdin) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --url"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --token-stdin"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_auth_status()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --version|-V) _used_3=1 ;;
      --agent) _used_4=1 ;;
      --input-output) _used_5=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_auth_logout()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --version|-V) _used_3=1 ;;
      --agent) _used_4=1 ;;
      --input-output) _used_5=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      list)
        _forgejo_repo_list "$i"
        return
        ;;
      view)
        _forgejo_repo_view "$i"
        return
        ;;
      clone)
        _forgejo_repo_clone "$i"
        return
        ;;
      create)
        _forgejo_repo_create "$i"
        return
        ;;
      edit)
        _forgejo_repo_edit "$i"
        return
        ;;
      rename)
        _forgejo_repo_rename "$i"
        return
        ;;
      archive)
        _forgejo_repo_archive "$i"
        return
        ;;
      unarchive)
        _forgejo_repo_unarchive "$i"
        return
        ;;
      delete)
        _forgejo_repo_delete "$i"
        return
        ;;
      fork)
        _forgejo_repo_fork "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'list' 'view' 'clone' 'create' 'edit' 'rename' 'archive' 'unarchive' 'delete' 'fork'
}

_forgejo_repo_list()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --owner) _used_3=1 ;;
      --page) _used_4=1 ;;
      --limit) _used_5=1 ;;
      --visibility) _used_6=1 ;;
      --archived) _used_7=1 ;;
      --version|-V) _used_8=1 ;;
      --agent) _used_9=1 ;;
      --input-output) _used_10=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --owner"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --page"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --limit"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --visibility"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --archived"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_view()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_clone()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --remote) _used_4=1 ;;
      --version|-V) _used_5=1 ;;
      --agent) _used_6=1 ;;
      --input-output) _used_7=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --remote"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  # Positional argument completions
  local _position=0 _skip_next=0 _end_of_options=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    if (( _end_of_options )); then
      ((_position += 1))
      continue
    fi
    case "${words[i]}" in
      --) _end_of_options=1 ;;
      --approve) ;;
      --dry-run) ;;
      --host) _skip_next=1 ;;
      --host=*) ;;
      --repo) _skip_next=1 ;;
      --repo=*) ;;
      --remote) _skip_next=1 ;;
      --remote=*) ;;
      --version|-V) ;;
      --agent) ;;
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      -*) ;;
      *) ((_position += 1)) ;;
    esac
  done
  case "$_position" in
    1)
      _forgejo--paths -d "$cur" "$_comp_word"
      return
      ;;
  esac
}

_forgejo_repo_create()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --owner) _used_3=1 ;;
      --description) _used_4=1 ;;
      --private) _used_5=1 ;;
      --init) _used_6=1 ;;
      --default-branch) _used_7=1 ;;
      --source) _used_8=1 ;;
      --remote) _used_9=1 ;;
      --push) _used_10=1 ;;
      --version|-V) _used_11=1 ;;
      --agent) _used_12=1 ;;
      --input-output) _used_13=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --owner"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --description"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --private"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --init"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --default-branch"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --source"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --remote"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --push"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_edit()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --description) _used_4=1 ;;
      --website) _used_5=1 ;;
      --default-branch) _used_6=1 ;;
      --visibility) _used_7=1 ;;
      --version|-V) _used_8=1 ;;
      --agent) _used_9=1 ;;
      --input-output) _used_10=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --description"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --website"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --default-branch"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --visibility"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_rename()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_archive()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_unarchive()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_delete()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_repo_fork()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --owner) _used_4=1 ;;
      --name) _used_5=1 ;;
      --clone) _used_6=1 ;;
      --remote) _used_7=1 ;;
      --version|-V) _used_8=1 ;;
      --agent) _used_9=1 ;;
      --input-output) _used_10=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --owner"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --name"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --clone"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --remote"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      list)
        _forgejo_issue_list "$i"
        return
        ;;
      view)
        _forgejo_issue_view "$i"
        return
        ;;
      create)
        _forgejo_issue_create "$i"
        return
        ;;
      edit)
        _forgejo_issue_edit "$i"
        return
        ;;
      close)
        _forgejo_issue_close "$i"
        return
        ;;
      reopen)
        _forgejo_issue_reopen "$i"
        return
        ;;
      comment)
        _forgejo_issue_comment "$i"
        return
        ;;
      delete)
        _forgejo_issue_delete "$i"
        return
        ;;
      pin)
        _forgejo_issue_pin "$i"
        return
        ;;
      unpin)
        _forgejo_issue_unpin "$i"
        return
        ;;
      status)
        _forgejo_issue_status "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'list' 'view' 'create' 'edit' 'close' 'reopen' 'comment' 'delete' 'pin' 'unpin' 'status'
}

_forgejo_issue_list()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14="" _used_15="" _used_16="" _used_17="" _used_18=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --state) _used_4=1 ;;
      --label) _used_5=1 ;;
      --assignee) _used_6=1 ;;
      --author) _used_7=1 ;;
      --mention) _used_8=1 ;;
      --milestone) _used_9=1 ;;
      --search) _used_10=1 ;;
      --type) _used_11=1 ;;
      --sort) _used_12=1 ;;
      --page) _used_13=1 ;;
      --limit) _used_14=1 ;;
      --all) _used_15=1 ;;
      --version|-V) _used_16=1 ;;
      --agent) _used_17=1 ;;
      --input-output) _used_18=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --state"
  _filtered_flags+=" --label"
  _filtered_flags+=" --assignee"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --author"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --mention"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --milestone"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --search"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --type"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --sort"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --page"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --limit"
  [[ -n "$_used_15" ]] || _filtered_flags+=" --all"
  [[ -n "$_used_16" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_17" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_18" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_view()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --comments) _used_4=1 ;;
      --version|-V) _used_5=1 ;;
      --agent) _used_6=1 ;;
      --input-output) _used_7=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --comments"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_create()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --title) _used_4=1 ;;
      --body) _used_5=1 ;;
      --body-file) _used_6=1 ;;
      --assignee) _used_7=1 ;;
      --label) _used_8=1 ;;
      --milestone) _used_9=1 ;;
      --due-date) _used_10=1 ;;
      --version|-V) _used_11=1 ;;
      --agent) _used_12=1 ;;
      --input-output) _used_13=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --title"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --body-file"
  _filtered_flags+=" --assignee"
  _filtered_flags+=" --label"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --milestone"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --due-date"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_edit()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --title) _used_4=1 ;;
      --body) _used_5=1 ;;
      --body-file) _used_6=1 ;;
      --assignee) _used_7=1 ;;
      --label) _used_8=1 ;;
      --clear-labels) _used_9=1 ;;
      --milestone) _used_10=1 ;;
      --due-date) _used_11=1 ;;
      --version|-V) _used_12=1 ;;
      --agent) _used_13=1 ;;
      --input-output) _used_14=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --title"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --body-file"
  _filtered_flags+=" --assignee"
  _filtered_flags+=" --label"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --clear-labels"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --milestone"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --due-date"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_close()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_reopen()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_comment()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --body) _used_4=1 ;;
      --body-file) _used_5=1 ;;
      --version|-V) _used_6=1 ;;
      --agent) _used_7=1 ;;
      --input-output) _used_8=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --body-file"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_delete()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_pin()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_unpin()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_issue_status()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      list)
        _forgejo_pr_list "$i"
        return
        ;;
      view)
        _forgejo_pr_view "$i"
        return
        ;;
      create)
        _forgejo_pr_create "$i"
        return
        ;;
      edit)
        _forgejo_pr_edit "$i"
        return
        ;;
      comment)
        _forgejo_pr_comment "$i"
        return
        ;;
      diff)
        _forgejo_pr_diff "$i"
        return
        ;;
      checkout)
        _forgejo_pr_checkout "$i"
        return
        ;;
      checks)
        _forgejo_pr_checks "$i"
        return
        ;;
      review)
        _forgejo_pr_review "$i"
        return
        ;;
      merge)
        _forgejo_pr_merge "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'list' 'view' 'create' 'edit' 'comment' 'diff' 'checkout' 'checks' 'review' 'merge'
}

_forgejo_pr_list()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14="" _used_15="" _used_16=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --state) _used_4=1 ;;
      --base) _used_5=1 ;;
      --head) _used_6=1 ;;
      --author) _used_7=1 ;;
      --label) _used_8=1 ;;
      --milestone) _used_9=1 ;;
      --sort) _used_10=1 ;;
      --page) _used_11=1 ;;
      --limit) _used_12=1 ;;
      --all) _used_13=1 ;;
      --version|-V) _used_14=1 ;;
      --agent) _used_15=1 ;;
      --input-output) _used_16=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --state"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --base"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --head"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --author"
  _filtered_flags+=" --label"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --milestone"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --sort"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --page"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --limit"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --all"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_15" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_16" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_view()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --comments) _used_4=1 ;;
      --version|-V) _used_5=1 ;;
      --agent) _used_6=1 ;;
      --input-output) _used_7=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --comments"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_create()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14="" _used_15=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --title) _used_4=1 ;;
      --body) _used_5=1 ;;
      --body-file) _used_6=1 ;;
      --base) _used_7=1 ;;
      --head) _used_8=1 ;;
      --assignee) _used_9=1 ;;
      --label) _used_10=1 ;;
      --milestone) _used_11=1 ;;
      --reviewer) _used_12=1 ;;
      --version|-V) _used_13=1 ;;
      --agent) _used_14=1 ;;
      --input-output) _used_15=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --title"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --body-file"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --base"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --head"
  _filtered_flags+=" --assignee"
  _filtered_flags+=" --label"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --milestone"
  _filtered_flags+=" --reviewer"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_15" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_edit()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --title) _used_4=1 ;;
      --body) _used_5=1 ;;
      --body-file) _used_6=1 ;;
      --base) _used_7=1 ;;
      --assignee) _used_8=1 ;;
      --label) _used_9=1 ;;
      --clear-labels) _used_10=1 ;;
      --milestone) _used_11=1 ;;
      --version|-V) _used_12=1 ;;
      --agent) _used_13=1 ;;
      --input-output) _used_14=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --title"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --body-file"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --base"
  _filtered_flags+=" --assignee"
  _filtered_flags+=" --label"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --clear-labels"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --milestone"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_comment()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --body) _used_4=1 ;;
      --body-file) _used_5=1 ;;
      --version|-V) _used_6=1 ;;
      --agent) _used_7=1 ;;
      --input-output) _used_8=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --body-file"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_diff()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --output)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --patch) _used_4=1 ;;
      --binary) _used_5=1 ;;
      --output) _used_6=1 ;;
      --version|-V) _used_7=1 ;;
      --agent) _used_8=1 ;;
      --input-output) _used_9=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --patch"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --binary"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --output"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_checkout()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --branch) _used_4=1 ;;
      --force) _used_5=1 ;;
      --remote) _used_6=1 ;;
      --version|-V) _used_7=1 ;;
      --agent) _used_8=1 ;;
      --input-output) _used_9=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --branch"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --force"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --remote"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_checks()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --watch) _used_4=1 ;;
      --interval) _used_5=1 ;;
      --timeout) _used_6=1 ;;
      --version|-V) _used_7=1 ;;
      --agent) _used_8=1 ;;
      --input-output) _used_9=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --watch"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --interval"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --timeout"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_review()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --body-file)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --request-changes) _used_4=1 ;;
      --comment) _used_5=1 ;;
      --body) _used_6=1 ;;
      --body-file) _used_7=1 ;;
      --version|-V) _used_8=1 ;;
      --agent) _used_9=1 ;;
      --input-output) _used_10=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --request-changes"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --comment"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --body"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --body-file"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_pr_merge()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --merge) _used_4=1 ;;
      --rebase) _used_5=1 ;;
      --rebase-merge) _used_6=1 ;;
      --squash) _used_7=1 ;;
      --fast-forward-only) _used_8=1 ;;
      --delete-branch) _used_9=1 ;;
      --match-head) _used_10=1 ;;
      --when-checks-succeed) _used_11=1 ;;
      --version|-V) _used_12=1 ;;
      --agent) _used_13=1 ;;
      --input-output) _used_14=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --merge"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --rebase"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --rebase-merge"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --squash"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --fast-forward-only"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --delete-branch"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --match-head"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --when-checks-succeed"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_workflow()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      list)
        _forgejo_workflow_list "$i"
        return
        ;;
      view)
        _forgejo_workflow_view "$i"
        return
        ;;
      run)
        _forgejo_workflow_run "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'list' 'view' 'run'
}

_forgejo_workflow_list()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --version|-V) _used_2=1 ;;
      --agent) _used_3=1 ;;
      --input-output) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_workflow_view()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --version|-V) _used_2=1 ;;
      --agent) _used_3=1 ;;
      --input-output) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_workflow_run()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --ref) _used_4=1 ;;
      --field) _used_5=1 ;;
      --watch) _used_6=1 ;;
      --interval) _used_7=1 ;;
      --timeout) _used_8=1 ;;
      --version|-V) _used_9=1 ;;
      --agent) _used_10=1 ;;
      --input-output) _used_11=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --ref"
  _filtered_flags+=" --field"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --watch"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --interval"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --timeout"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  # Subcommand dispatch
  local cmd _skip_next=0
  for ((i = _command_index + 1; i < cword; i++)); do
    if (( _skip_next )); then
      _skip_next=0
      continue
    fi
    case "${words[i]}" in
      --input-output) _skip_next=1 ;;
      --input-output=*) ;;
      list)
        _forgejo_run_list "$i"
        return
        ;;
      view)
        _forgejo_run_view "$i"
        return
        ;;
      cancel)
        _forgejo_run_cancel "$i"
        return
        ;;
      delete)
        _forgejo_run_delete "$i"
        return
        ;;
      download)
        _forgejo_run_download "$i"
        return
        ;;
      watch)
        _forgejo_run_watch "$i"
        return
        ;;
      rerun)
        _forgejo_run_rerun "$i"
        return
        ;;
    esac
  done

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --version|-V) _used_0=1 ;;
      --agent) _used_1=1 ;;
      --input-output) _used_2=1 ;;
      --approve) _used_3=1 ;;
      --dry-run) _used_4=1 ;;
    esac
  done
  local _filtered_flags=""
  [[ -n "$_used_0" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --input-output"
  _filtered_flags+=" --approve"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --dry-run"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

  _forgejo--choices "$cur" "$_comp_word" 'list' 'view' 'cancel' 'delete' 'download' 'watch' 'rerun'
}

_forgejo_run_list()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11="" _used_12="" _used_13="" _used_14="" _used_15=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --workflow) _used_4=1 ;;
      --event) _used_5=1 ;;
      --status) _used_6=1 ;;
      --ref) _used_7=1 ;;
      --commit) _used_8=1 ;;
      --run-number) _used_9=1 ;;
      --page) _used_10=1 ;;
      --limit) _used_11=1 ;;
      --all) _used_12=1 ;;
      --version|-V) _used_13=1 ;;
      --agent) _used_14=1 ;;
      --input-output) _used_15=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --workflow"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --event"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --status"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --ref"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --commit"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --run-number"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --page"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --limit"
  [[ -n "$_used_12" ]] || _filtered_flags+=" --all"
  [[ -n "$_used_13" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_14" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_15" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run_view()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --output)
      _forgejo--paths -f "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9="" _used_10="" _used_11=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --job) _used_4=1 ;;
      --job-id) _used_5=1 ;;
      --log) _used_6=1 ;;
      --log-failed) _used_7=1 ;;
      --output) _used_8=1 ;;
      --version|-V) _used_9=1 ;;
      --agent) _used_10=1 ;;
      --input-output) _used_11=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --job"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --job-id"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --log"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --log-failed"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --output"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_10" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_11" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run_cancel()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run_delete()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --version|-V) _used_4=1 ;;
      --agent) _used_5=1 ;;
      --input-output) _used_6=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run_download()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --dir)
      _forgejo--paths -d "$cur" "$_comp_word"
      return
      ;;
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --artifact) _used_4=1 ;;
      --dir) _used_5=1 ;;
      --version|-V) _used_6=1 ;;
      --agent) _used_7=1 ;;
      --input-output) _used_8=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  _filtered_flags+=" --artifact"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --dir"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run_watch()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8="" _used_9=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --interval) _used_4=1 ;;
      --timeout) _used_5=1 ;;
      --exit-status) _used_6=1 ;;
      --version|-V) _used_7=1 ;;
      --agent) _used_8=1 ;;
      --input-output) _used_9=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --interval"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --timeout"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --exit-status"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_9" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo_run_rerun()
{
  local cur prev words cword i
  local _command_index="$1"
  _init_completion -n "$COMP_WORDBREAKS" || return

  # Flag value completions
  case "$prev" in
    --input-output)
      _forgejo--choices "$cur" "$_comp_word" 'json'
      return
      ;;
  esac

  local _used_0="" _used_1="" _used_2="" _used_3="" _used_4="" _used_5="" _used_6="" _used_7="" _used_8=""
  for ((i = 1; i < cword; i++)); do
    case "${words[i]%%=*}" in
      --approve) _used_0=1 ;;
      --dry-run) _used_1=1 ;;
      --host) _used_2=1 ;;
      --repo) _used_3=1 ;;
      --job) _used_4=1 ;;
      --job-id) _used_5=1 ;;
      --version|-V) _used_6=1 ;;
      --agent) _used_7=1 ;;
      --input-output) _used_8=1 ;;
    esac
  done
  local _filtered_flags=""
  _filtered_flags+=" --approve"
  [[ -n "$_used_1" ]] || _filtered_flags+=" --dry-run"
  [[ -n "$_used_2" ]] || _filtered_flags+=" --host"
  [[ -n "$_used_3" ]] || _filtered_flags+=" --repo"
  [[ -n "$_used_4" ]] || _filtered_flags+=" --job"
  [[ -n "$_used_5" ]] || _filtered_flags+=" --job-id"
  [[ -n "$_used_6" ]] || _filtered_flags+=" --version -V"
  [[ -n "$_used_7" ]] || _filtered_flags+=" --agent"
  [[ -n "$_used_8" ]] || _filtered_flags+=" --input-output"

  # Complete flags (filtered) and subcommands
  if [[ "$cur" == -* ]]; then
    COMPREPLY=( $(compgen -W "$_filtered_flags" -- "$cur") )
    return
  fi

}

_forgejo() {
  _forgejo_effect "$@"
  local suggestions candidate existing i
  if (( COMP_CWORD == 1 )); then
    suggestions="--version"
  else
    case "${COMP_WORDS[1]}" in
    smoke) suggestions="echo --agent" ;;
    auth) suggestions="login status logout --agent" ;;
    repo) suggestions="list view clone create edit rename archive unarchive delete fork --agent" ;;
    issue) suggestions="list view create edit close reopen comment delete pin unpin status --agent" ;;
    pr) suggestions="list view create edit comment diff checkout checks review merge --agent" ;;
    workflow) suggestions="list view run --agent" ;;
    run) suggestions="list view cancel delete download watch rerun --agent" ;;
      *) suggestions="--agent --dry-run --approve --input-output" ;;
    esac
    for ((i = 1; i + 1 < COMP_CWORD; i++)); do
      if [[ "${COMP_WORDS[i]}" == --input-output && "${COMP_WORDS[i+1]}" == json ]]; then
        suggestions="$suggestions --dry-run --approve"
        break
      fi
    done
  fi
  while IFS= read -r candidate; do
    for existing in "${COMPREPLY[@]}"; do
      [[ "$existing" == "$candidate" ]] && continue 2
    done
    COMPREPLY+=("$candidate")
  done < <(compgen -W "$suggestions" -- "$2")
  return 0
}
complete -F _forgejo forgejo
###-end-forgejo-completions-###
