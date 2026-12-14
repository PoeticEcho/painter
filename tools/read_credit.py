"""python3 tools/read_credit.py artwork.png"""
import struct
import sys
import zlib
from pathlib import Path

def read(path):
    b = Path(path).read_bytes()
    if not b.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('PNG 파일이 아닙니다')
    pos, result = 8, {}
    while pos + 12 <= len(b):
        size = struct.unpack_from('>I', b, pos)[0]
        kind = b[pos+4:pos+8]
        end = pos+8+size
        if end+4 > len(b) or zlib.crc32(b[pos+4:end]) != struct.unpack_from('>I', b, end)[0]:
            raise ValueError('손상된 PNG 청크')
        if kind == b'iTXt':
            key, record = b[pos+8:end].split(b'\0', 1)
            if record[:2] == b'\0\0':
                _, _, text = record[2:].split(b'\0', 2)
                if key in (b'Author', b'Software', b'Impasto.WorkID', b'Impasto.ExportedUTC'):
                    result[key.decode()] = text.decode('utf-8')
        if kind == b'IEND':
            return result
        pos = end+4
    raise ValueError('불완전한 PNG 파일')

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('사용법: python3 tools/read_credit.py artwork.png')
    try:
        fields = read(sys.argv[1])
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
    print('\n'.join(f'{k} = {v}' for k, v in fields.items()) or 'Impasto 작가 기록이 없습니다.')
