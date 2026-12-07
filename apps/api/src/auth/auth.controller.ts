import { Controller, Get, Req, UnauthorizedException } from "@nestjs/common";
import { AuthenticatedRequest } from "./authenticated-request.js";

@Controller("auth")
export class AuthController {
  @Get("me")
  getCurrentUser(@Req() request: AuthenticatedRequest) {
    const user = request.user;
    if (!user) throw new UnauthorizedException();

    return {
      uid: user.uid,
      email: user.email ?? null,
      name: user.name ?? null,
      emailVerified: user.email_verified ?? false,
    };
  }
}
