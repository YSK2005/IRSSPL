from __future__ import annotations

from typing import Any


class PendingAadhaarProvider:
    """Extensible placeholder for future authorized UIDAI / Digilocker / eKYC Aadhaar verification.

    Never simulates fake verification responses. Always reports unavailable until an authorized
    provider is configured.
    """

    provider_name = "NONE_CONFIGURED"

    def get_status(self) -> dict[str, Any]:
        return {
            "available": False,
            "provider": self.provider_name,
            "status": "NOT_AVAILABLE",
            "message": (
                "Aadhaar verification integration is not currently available in this environment. "
                "Please choose 'Skip for Now' to complete registration."
            ),
        }

    def initiate_verification(self, *_args: Any, **_kwargs: Any) -> dict[str, Any]:
        return {
            "available": False,
            "verified": False,
            "status": "NOT_VERIFIED",
            "message": (
                "Aadhaar verification is pending authorized integration. "
                "No fake verification was generated; use 'Skip for Now'."
            ),
        }


def get_aadhaar_provider() -> PendingAadhaarProvider:
    return PendingAadhaarProvider()
