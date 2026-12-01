#!/usr/bin/env python3
"""
Comprehensive fix for TypeScript compilation errors.
"""

import re
from pathlib import Path

def fix_logger_calls(content: str) -> str:
    """Fix logger calls to use pino format: logger.info({meta}, 'message')"""
    # Pattern: logger.level('message', {meta}) -> logger.level({meta}, 'message')
    pattern = r'(logger\.(trace|debug|info|warn|error|fatal))\(\s*([^,]+),\s*(\{[^}]+\})\s*\)'

    def replace(match):
        level = match.group(2)
        message = match.group(3)
        meta = match.group(4)
        return f'logger.{level}({meta}, {message})'

    content = re.sub(pattern, replace, content)

    # Pattern for logger.level('message') - no meta
    pattern2 = r'(logger\.(trace|debug|info|warn|error|fatal))\(\s*([^,]+)\s*\)'

    def replace2(match):
        level = match.group(2)
        message = match.group(3)
        if not message.strip().startswith('{'):
            return f'logger.{level}({{}}, {message})'
        return match.group(0)

    content = re.sub(pattern2, replace2, content)
    return content

def fix_ts3_config(content: str) -> str:
    """Fix TS3 config: queryPort -> port, serverId as number"""
    # queryPort -> port
    content = content.replace('queryPort: config.teamspeak.queryPort,', 'port: config.teamspeak.port,')
    content = content.replace('queryPort: config.teamspeak.queryPort', 'port: config.teamspeak.port')
    # serverId should be number
    content = re.sub(r'serverId:\s*config\.teamspeak\.serverId', 'serverId: Number(config.teamspeak.serverId)', content)
    return content

def fix_logger_meta_order(content: str) -> str:
    """Fix logger calls to have meta first, message second"""
    # This is a more comprehensive fix for logger calls
    lines = content.split('\n')
    new_lines = []
    for line in lines:
        # Match logger calls with message first, meta second
        match = re.match(r'^(\s*)(logger\.(trace|debug|info|warn|error|fatal))\(\s*([^,]+),\s*(\{[^}]+\})\s*\);', line)
        if match:
            indent = match.group(1)
            level = match.group(3)
            msg = match.group(4)
            meta = match.group(5)
            new_line = f'{indent}logger.{match.group(3)}({meta}, {msg});'
            new_lines.append(new_line)
            continue
        new_lines.append(line)
    return '\n'.join(new_lines)

def process_file(filepath: Path):
    content = filepath.read_text(encoding='utf-8')
    original = content

    content = fix_logger_calls(content)
    content = fix_ts3_config(content)
    # Apply more specific fixes
    content = content.replace("logger.info('Starting TeamSpeak to Discord Bridge...');", "logger.info({}, 'Starting TeamSpeak to Discord Bridge...');")
    content = content.replace("logger.info('Configuration loaded', {", "logger.info({")
    content = content.replace("logger.info('Bridge starting', {", "logger.info({")
    content = content.replace("logger.info('Initializing TeamSpeak client...');", "logger.info({}, 'Initializing TeamSpeak client...');")
    content = content.replace("logger.info('TeamSpeak client connected');", "logger.info({}, 'TeamSpeak client connected');")
    content = content.replace("logger.info('Initializing Discord client...');", "logger.info({}, 'Initializing Discord client...');")
    content = content.replace("logger.info('Discord client connected');", "logger.info({}, 'Discord client connected');")
    content = content.replace("logger.info('Initializing Bridge Core...');", "logger.info({}, 'Initializing Bridge Core...');")
    content = content.replace("logger.info('Bridge initialization complete');", "logger.info({}, 'Bridge initialization complete');")
    content = content.replace("logger.info('Bridge is running. Press Ctrl+C to stop.');", "logger.info({}, 'Bridge is running. Press Ctrl+C to stop.');")
    content = content.replace("logger.info('Received ${signal}, shutting down gracefully...');", "logger.info({ signal }, 'Received ${signal}, shutting down gracefully...');")
    content = content.replace("logger.error('Error during shutdown', { error });", "logger.error({ error }, 'Error during shutdown');")
    content = content.replace("logger.fatal('Non-operational error, exiting');", "logger.fatal({}, 'Non-operational error, exiting');")
    content = content.replace("logger.fatal('Unexpected error during startup', { error: String(error) });", "logger.fatal({ error: String(error) }, 'Unexpected error during startup');")

    # Fix config access
    content = content.replace("queryPort: config.teamspeak.queryPort,", "port: config.teamspeak.port,")
    content = content.replace("queryPort: config.teamspeak.queryPort", "port: config.teamspeak.port")
    content = content.replace("serverId: config.teamspeak.serverId,", "serverId: Number(config.teamspeak.serverId),")
    content = content.replace("serverId: config.teamspeak.serverId", "Number(config.teamspeak.serverId)")

    # Fix npm_package_version
    content = content.replace("process.env.npm_package_version", "process.env['npm_package_version']")

    return content

def process_file(filepath: Path):
    content = filepath.read_text(encoding='utf-8')
    original = content
    content = fix_logger_calls(content)
    content = fix_ts3_config(content)
    content = fix_logger_meta_order(content)
    if content != original:
        filepath.write_text(content, encoding='utf-8')
        print(f"Fixed: {filepath}")
        return True
    return False

def main():
    src_dir = Path('src')
    files = list(src_dir.rglob('*.ts'))
    fixed = 0
    for filepath in files:
        if filepath.name == 'logger.ts':
            continue
        if process_file(filepath):
            fixed += 1
    print(f"Fixed {fixed} files")

if __name__ == '__main__':
    main()