import { $authHost, $host } from './index';

export const check = async () => {
    const { data } = await $authHost.get('users/auth');
    return data;
};

export const googleConfiguration = async () => {
    const { data } = await $host.get('users/google/config');
    return data;
};

export const logout = async () => {
    await $authHost.post('users/logout');
};

export const updateProfile = async (payload) => {
    const { data } = await $authHost.patch('users/profile', payload);
    return data;
};

export const fetchUsersAdmin = async () => {
    const { data } = await $authHost.get('users');
    return data;
};

export const deleteUserAdmin = async (id) => {
    const { data } = await $authHost.delete(`users/${id}`);
    return data;
};
