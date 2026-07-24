import { initializeApp } from 'firebase/app'
import { getAnalytics, isSupported } from 'firebase/analytics'

const firebaseConfig = {
  apiKey: 'AIzaSyCXrIGTpT5KiKDmWTzUeOUMKCaMQ7TbafE',
  authDomain: 'esserdb.firebaseapp.com',
  projectId: 'esserdb',
  storageBucket: 'esserdb.firebasestorage.app',
  messagingSenderId: '669587485728',
  appId: '1:669587485728:web:193df5c96ab1b84ecbb845',
  measurementId: 'G-H2MYSLZG7Z',
}

export const app = initializeApp(firebaseConfig)

export let analytics = null
isSupported().then((supported) => {
  if (supported) {
    analytics = getAnalytics(app)
  }
})
