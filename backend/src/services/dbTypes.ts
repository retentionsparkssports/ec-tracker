/** Antarmuka minimal pool MySQL agar handler bisa diuji dengan pool tiruan. */
export interface DbLike {
  execute(sql: string, params: unknown[]): Promise<[unknown, ...unknown[]]>;
}
