/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as authUsers from "../authUsers.js";
import type * as authorization from "../authorization.js";
import type * as cafeProfile from "../cafeProfile.js";
import type * as cafeSettings from "../cafeSettings.js";
import type * as cafes from "../cafes.js";
import type * as http from "../http.js";
import type * as menuAddonGroups from "../menuAddonGroups.js";
import type * as menuAddons from "../menuAddons.js";
import type * as menuAvailability from "../menuAvailability.js";
import type * as menuCategories from "../menuCategories.js";
import type * as menuItems from "../menuItems.js";
import type * as menuRules from "../menuRules.js";
import type * as menuVariants from "../menuVariants.js";
import type * as roles from "../roles.js";
import type * as staff from "../staff.js";
import type * as tables from "../tables.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  authUsers: typeof authUsers;
  authorization: typeof authorization;
  cafeProfile: typeof cafeProfile;
  cafeSettings: typeof cafeSettings;
  cafes: typeof cafes;
  http: typeof http;
  menuAddonGroups: typeof menuAddonGroups;
  menuAddons: typeof menuAddons;
  menuAvailability: typeof menuAvailability;
  menuCategories: typeof menuCategories;
  menuItems: typeof menuItems;
  menuRules: typeof menuRules;
  menuVariants: typeof menuVariants;
  roles: typeof roles;
  staff: typeof staff;
  tables: typeof tables;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
};
