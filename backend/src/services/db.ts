import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'
import logger from '../common/logger'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is not set')
}

export const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

export const connectDB = async () => {
  await prisma.$connect()
  logger.info('Connected to PostgreSQL')
}

export const disconnectDB = async () => {
  await prisma.$disconnect()
  logger.info('Disconnected from PostgreSQL')
}
