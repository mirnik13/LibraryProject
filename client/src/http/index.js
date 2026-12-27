import axios from 'axios';
import { getApiBase } from '../utils/apiBase';

const options = { baseURL: getApiBase(), withCredentials: true };
const $host = axios.create(options);
const $authHost = axios.create(options);

export { $host, $authHost };
