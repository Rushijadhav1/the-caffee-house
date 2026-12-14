import type { BetterAuthOptions } from "better-auth"
import type { GenericCtx } from "@convex-dev/better-auth"
import { ConvexError } from "convex/values"
import { authComponent } from "./auth"
import type { DataModel } from "./_generated/dataModel"

export type BetterAuthUser = {
  _id: string
  email?: string
  name?: string
  createdAt?: Date | number
}

export async function findBetterAuthUser(ctx: GenericCtx<DataModel>, userId: string) {
  const adapter = authComponent.adapter(ctx)({} as BetterAuthOptions)
  return await adapter.findOne<BetterAuthUser>({
    model: "user",
    where: [{ field: "_id", value: userId }],
  })
}

export async function findBetterAuthUserByEmail(ctx: GenericCtx<DataModel>, email: string) {
  const adapter = authComponent.adapter(ctx)({} as BetterAuthOptions)
  return await adapter.findOne<BetterAuthUser>({
    model: "user",
    where: [{ field: "email", value: email }],
  })
}

export async function requireBetterAuthUser(ctx: GenericCtx<DataModel>, userId: string) {
  const user = await findBetterAuthUser(ctx, userId)

  if (!user) {
    throw new ConvexError({
      code: "NOT_FOUND",
      message: "Better Auth user does not exist",
    })
  }

  return { userId }
}
