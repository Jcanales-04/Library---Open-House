import type { SavedBook } from '../types/book'

const ACHIEVEMENTS_STORAGE_KEY = 'library-open-house-achievements'

export interface Achievement {
  id: string
  title: string
  description: string
  icon: string
  requirement: string
  unlockedAt: string | null
}

interface SavedAchievement {
  id: string
  unlockedAt: string
}

interface AchievementSyncResult {
  achievements: Achievement[]
  newlyUnlocked: Achievement[]
}

const ACHIEVEMENT_DEFINITIONS = [
  {
    id: 'first-book',
    title: 'Mi primer libro',
    description: 'Has agregado tu primer libro a tu biblioteca.',
    icon: '⭐',
    requirement: 'Agrega un libro a tu biblioteca.',
    condition: (books: SavedBook[]) => books.length >= 1,
  },
  {
    id: 'first-finished',
    title: 'Mi primera historia',
    description: 'Has terminado tu primer libro. ¡Felicidades!',
    icon: '🏆',
    requirement: 'Termina tu primer libro.',
    condition: (books: SavedBook[]) =>
      books.filter((book) => book.status === 'finished').length >= 1,
  },
  {
    id: 'five-finished',
    title: 'Coleccionista de historias',
    description: 'Cinco historias completadas. ¡Vas por un gran camino!',
    icon: '📚',
    requirement: 'Termina 5 libros.',
    condition: (books: SavedBook[]) =>
      books.filter((book) => book.status === 'finished').length >= 5,
  },
  {
    id: 'ten-finished',
    title: 'Amante de la lectura',
    description: 'Has completado diez libros. ¡Un gran recorrido!',
    icon: '👑',
    requirement: 'Termina 10 libros.',
    condition: (books: SavedBook[]) =>
      books.filter((book) => book.status === 'finished').length >= 10,
  },
]

function getSavedAchievements(): SavedAchievement[] {
  try {
    const storedAchievements = localStorage.getItem(
      ACHIEVEMENTS_STORAGE_KEY
    )

    return storedAchievements
      ? JSON.parse(storedAchievements) as SavedAchievement[]
      : []
  } catch {
    return []
  }
}

function saveAchievements(achievements: SavedAchievement[]): void {
  localStorage.setItem(
    ACHIEVEMENTS_STORAGE_KEY,
    JSON.stringify(achievements)
  )
}

export function syncAchievementsAndGetNewlyUnlocked(
  books: SavedBook[]
): AchievementSyncResult {
  const savedAchievements = getSavedAchievements()

  const unlockedIds = new Set(
    savedAchievements.map((achievement) => achievement.id)
  )

  const newlyUnlocked: Achievement[] = []

  ACHIEVEMENT_DEFINITIONS.forEach((achievement) => {
    const alreadyUnlocked = unlockedIds.has(achievement.id)
    const meetsRequirement = achievement.condition(books)

    if (!alreadyUnlocked && meetsRequirement) {
      const unlockedAt = new Date().toISOString()

      savedAchievements.push({
        id: achievement.id,
        unlockedAt,
      })

      unlockedIds.add(achievement.id)

      newlyUnlocked.push({
        id: achievement.id,
        title: achievement.title,
        description: achievement.description,
        icon: achievement.icon,
        requirement: achievement.requirement,
        unlockedAt,
      })
    }
  })

  if (newlyUnlocked.length > 0) {
    saveAchievements(savedAchievements)
  }

  const achievements = ACHIEVEMENT_DEFINITIONS.map((achievement) => {
    const savedAchievement = savedAchievements.find(
      (saved) => saved.id === achievement.id
    )

    return {
      id: achievement.id,
      title: achievement.title,
      description: achievement.description,
      icon: achievement.icon,
      requirement: achievement.requirement,
      unlockedAt: savedAchievement?.unlockedAt ?? null,
    }
  })

  return {
    achievements,
    newlyUnlocked,
  }
}


export function syncAchievements(
  books: SavedBook[]
): Achievement[] {
  return syncAchievementsAndGetNewlyUnlocked(books).achievements
}
