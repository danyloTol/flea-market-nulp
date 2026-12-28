import { Navigate, useNavigate } from 'react-router-dom';
import { createProduct, type CreateProductPayload } from '../api/products';
import ListingForm from '../components/product/ListingForm';
import { useAuth } from '../context/AuthContext';

export default function CreateListingPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  if (!token) return <Navigate to="/login?next=%2Fcreate" replace />;

  const publish = async (values: CreateProductPayload) => {
    const id = await createProduct(values, token);
    navigate(`/product/${encodeURIComponent(id)}`, { replace: true });
  };

  return <ListingForm token={token} onSave={publish} />;
}
