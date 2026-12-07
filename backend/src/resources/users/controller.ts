import { Request, Response, NextFunction } from 'express'
import { prisma } from '../../services/db'
import { User } from '../../generated/prisma/browser';

const getAll = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.user.findMany({ select: { name: true } })
    res.status(200).json(users.map((user) => user.name))
  } catch (error) {
    next(error)
  }
}

export default {
  getAll,
}
