import { updateTag, revalidateTag } from "next/cache"

/**
 * Resiliently invalidates user-scoped cache tags for read-your-own-writes consistency.
 */
export function safeInvalidateTags(tags: string[]) {
  for (const tag of tags) {
    try {
      updateTag(tag)
    } catch {
      try {
        revalidateTag(tag, "max")
      } catch {
        // Ignore outside request context
      }
    }
  }
}

/**
 * Background invalidation using 2-arg revalidateTag(tag, "max").
 */
export function safeRevalidateTagsMax(tags: string[]) {
  for (const tag of tags) {
    try {
      revalidateTag(tag, "max")
    } catch {
      // Ignore outside request context
    }
  }
}
