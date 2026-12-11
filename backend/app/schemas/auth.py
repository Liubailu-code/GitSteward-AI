from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

Role = Literal["owner", "maintainer", "developer", "viewer"]


class AuthLoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=256)


class DemoLoginRequest(BaseModel):
    role: Role


class AuthUser(BaseModel):
    id: UUID
    name: str
    email: str | None
    role: Role

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUser
