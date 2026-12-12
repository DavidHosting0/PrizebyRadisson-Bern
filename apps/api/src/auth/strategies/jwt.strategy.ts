import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionsService } from '../../permissions/permissions.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { SessionsService } from '../../sessions/sessions.service';

/** sid: login session (tokens issued before sessions existed have none). */
export type JwtPayload = { sub: string; email: string; role: string; sid?: string };

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly permissions: PermissionsService,
    private readonly sessions: SessionsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('jwt.accessSecret'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        permissionGrants: { select: { permission: true } },
        roleAssignments: {
          include: { role: { include: { permissions: { select: { permission: true } } } } },
        },
      },
    });
    if (!user?.isActive) throw new UnauthorizedException();
    // Keeps "zuletzt aktiv" current and refuses sessions that were ended (logout, admin).
    if (payload.sid && !(await this.sessions.touch(payload.sid))) {
      throw new UnauthorizedException('Session ended');
    }
    const grants = user.permissionGrants.map((g) => g.permission);
    const rolePerms = Array.from(
      new Set(user.roleAssignments.flatMap((a) => a.role.permissions.map((p) => p.permission))),
    );
    const effectivePermissions = this.permissions.effectiveFor(
      user.role,
      user.titlePrefix,
      grants,
      rolePerms,
    );
    return { ...user, effectivePermissions, sessionId: payload.sid };
  }
}
