import { prisma } from '../services/db'

const names = ['Alice Test', 'Bob Test', 'Charlie Test']

async function seedUsers() {
  for (const name of names) {
    const user = await prisma.user.upsert({
      where: { name },
      update: {},
      create: { name },
    })
    console.log(`${user.name}: ${user.id}`)
  }
}

seedUsers()
  .catch((error: unknown) => {
    console.error('Failed to seed users:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
