"""Cryptographic services to securely encrypt tokens and JSON files."""

import base64
import os
from pathlib import Path

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

from ams.config import get_config


def _get_key_path() -> Path:
    config = get_config()
    return config.data_path / ".ams_key"


def _get_or_create_key() -> bytes:
    key_path = _get_key_path()
    if key_path.exists():
        with open(key_path, "rb") as f:
            return f.read()

    # Generate a new Fernet key (url-safe base64-encoded 32-byte key)
    key = Fernet.generate_key()
    
    # Store it with restricted permissions
    key_path.parent.mkdir(parents=True, exist_ok=True)
    with open(key_path, "wb") as f:
        f.write(key)
        
    # Attempt to restrict file permissions to owner only
    try:
        if os.name != "nt":
            os.chmod(key_path, 0o600)
    except Exception:
        pass
        
    return key


def get_fernet() -> Fernet:
    key = _get_or_create_key()
    return Fernet(key)


def encrypt_string(plaintext: str) -> str:
    f = get_fernet()
    return f.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_string(ciphertext: str) -> str:
    f = get_fernet()
    return f.decrypt(ciphertext.encode("utf-8")).decode("utf-8")


def encrypt_file(file_path: Path) -> None:
    """Encrypts a file in-place."""
    if not file_path.exists():
        return
        
    with open(file_path, "rb") as f:
        data = f.read()
        
    f_obj = get_fernet()
    encrypted_data = f_obj.encrypt(data)
    
    with open(file_path, "wb") as f:
        f.write(encrypted_data)


def decrypt_file_content(file_path: Path) -> bytes:
    """Returns the decrypted content of a file."""
    if not file_path.exists():
        return b""
        
    with open(file_path, "rb") as f:
        data = f.read()
        
    try:
        f_obj = get_fernet()
        return f_obj.decrypt(data)
    except Exception:
        # If decryption fails, it might not be encrypted (e.g. legacy plain file)
        return data
