export interface UserTaskStats {
  user: string
  totalCreated: number
  totalCompleted: number
  completionRate: number
  lists: {
    listId: string
    listTitle: string
    created: number
    completed: number
  }[]
}

export interface ListStats {
  listTitle: string
  totalTasks: number
  totalCreated: number
  totalCompleted: number
  completionRate: number
  userCount: number
}

export interface YearStats {
  year: number
  tasks: TaskStats[]
  userStats: UserTaskStats[]
  listStats: ListStats[]
}

export interface WeatherDayInput {
  temp: number
  tempMin: number
  tempMax: number
  feelsLike: number
  humidity: number
  precip: number
  precipProb: number
  windSpeed: number
  windGust: number
  description: string
  icon: string
  sunrise: string
  sunset: string
}

export interface WeatherDayStats {
  date: string
  temp: number
  tempMin: number
  tempMax: number
  feelsLike: number
  humidity: number
  precip: number
  precipProb: number
  windSpeed: number
  windGust: number
  description: string
  icon: string
  sunrise: string
  sunset: string
  isRainy: boolean
  isSunny: boolean
}

export interface WeatherYearStats {
  year: number
  days: WeatherDayStats[]
  averageTemp: number
  rainyDays: number
  sunnyDays: number
  description: string
}

export interface TaskStats {
  listId: string
  listTitle: string
  createdIds: Set<string>
  completedIds: Set<string>
  created: number
  completed: number
}
