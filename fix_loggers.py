#!/usr/bin/env python3
"""
Fix logger calls to use pino format: logger.info({meta}, 'message')
instead of logger.info('message', {meta})
"""

import re
import sys
from pathlib import Path

def fix_logger_calls(content: str) -> str:
    """Fix logger calls to use pino format."""

    # Pattern: logger.level('message', {meta})
    # Replace with: logger.level({meta}, 'message')

    # Pattern for logger.level('message', {meta})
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
        # Only add empty object if it's not already an object
        if not message.strip().startswith('{'):
            return f'logger.{level}({{}}, {message})'
        return match.group(0)

    content = re.sub(pattern2, replace2, content)

    return content

def process_file(filepath: Path):
    content = filepath.read_text(encoding='utf-8')
    original = content
    content = fix_logger_calls(content)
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